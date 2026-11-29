import WebSocket from 'ws';
import type { Transport } from './backend';
export class MATransport implements Transport {
  private socket?: WebSocket;
  private opening?: Promise<void>;
  private pending = new Map<number, {resolve: (x: any) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout>; parts: any[]}>();
  private seq = 0;
  private closed = false;
  constructor(private url: string, private token: string, private timeout = 10000) {
    const u = new URL(url);
    const privateHost = u.hostname === 'localhost' || /^127\./.test(u.hostname) || /^10\./.test(u.hostname) || /^192\.168\./.test(u.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(u.hostname) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(u.hostname);
    if (!['ws:', 'wss:'].includes(u.protocol) || !privateHost || u.username || u.password || u.search || !token) throw Error('ma_private_url_and_token_required');
  }
  private async connect() {
    if (this.closed) throw Error('ma_closed');
    if (this.socket?.readyState === WebSocket.OPEN && !this.opening) return;
    if (this.opening) return this.opening;
    this.opening = new Promise<void>((resolve, reject) => {
      const socket = this.socket = new WebSocket(this.url, {handshakeTimeout: this.timeout});
      const timer = setTimeout(() => { socket.terminate(); reject(Error('ma_connect_timeout')); }, this.timeout);
      const fail = () => { clearTimeout(timer); reject(Error('ma_disconnected')); for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(Error('ma_outcome_unknown')); } this.pending.clear(); };
      socket.on('error', fail); socket.on('close', fail);
      socket.on('message', data => {
        let msg: any; try { msg = JSON.parse(data.toString()); } catch { return; }
        if (msg.message_id === undefined) return; // ServerInfo/events never trigger writes.
        // MA serializes correlation IDs as strings, including auth errors.
        const id = typeof msg.message_id === 'string' && /^\d+$/.test(msg.message_id) ? Number(msg.message_id) : msg.message_id;
        const p = this.pending.get(id); if (!p) return;
        if (msg.partial) { if (Array.isArray(msg.result)) p.parts.push(...msg.result); return; }
        clearTimeout(p.timer); this.pending.delete(id);
        if (msg.error_code !== undefined) p.reject(Error(`ma_rpc_rejected_${Number.isInteger(msg.error_code) ? msg.error_code : 'unknown'}`));
        else p.resolve(p.parts.length ? [...p.parts, ...(Array.isArray(msg.result) ? msg.result : [])] : msg.result);
      });
      socket.once('open', () => { void this.send('auth', {token: this.token}).then(() => { clearTimeout(timer); resolve(); }, (error: Error) => { clearTimeout(timer); reject(Error(/^ma_rpc_rejected_\d+$/.test(error.message) ? `ma_auth_failed_${error.message.slice('ma_rpc_rejected_'.length)}` : 'ma_auth_failed')); socket.terminate(); }); });
    }).finally(() => { this.opening = undefined; });
    return this.opening;
  }
  private send(command: string, args: Record<string, unknown>, current = () => true): Promise<any> {
    if (!current()) return Promise.reject(Error('stale_request'));
    if (this.socket?.readyState !== WebSocket.OPEN) return Promise.reject(Error('ma_disconnected'));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(Error('ma_timeout_unknown')); }, this.timeout);
      this.pending.set(id, {resolve, reject, timer, parts: []});
      if (!current()) { clearTimeout(timer); this.pending.delete(id); reject(Error('stale_request')); return; }
      this.socket!.send(JSON.stringify({message_id: id, command, args}), error => { if (error) { clearTimeout(timer); this.pending.delete(id); reject(Error('ma_outcome_unknown')); } });
    });
  }
  async request(command: string, args: Record<string, unknown> = {}, current = () => true) { await this.connect(); return this.send(command, args, current); }
  close() { this.closed = true; this.socket?.terminate(); this.token = ''; }
}
