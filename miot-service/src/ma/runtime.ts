import { createRouter, jsonResponse } from '@songloft/plugin-sdk';
import type { HTTPRequest, HTTPResponse, WebSocketRequest, InboundWebSocket } from '@songloft/plugin-sdk';
import { ConfigManager } from '../config/manager';
import { AccountManager } from '../account/manager';
import { AuthService } from '../auth/service';
import { ConversationMonitor } from '../conversation/monitor';
import { VoiceDispatcher } from '../voicecmd/dispatcher';
import { registerAccountHandlers } from '../handlers/account';
import { registerAuthHandlers } from '../handlers/auth';
import { registerConversationHandlers } from '../handlers/conversation';
import { initConversationStream, handleConversationWebSocket, WS_CONVERSATION_PATH } from '../ws/conversation-stream';
import { MABackend } from './backend';
import { MATransport } from './transport';
import { MAMusicService } from './music';
export async function createMARuntime() {
  // Credentials are environment-only: never stored in plugin config or returned by HTTP.
  const target = {accountId: process.env.MA_ACCOUNT_ID || '', deviceId: process.env.MA_DEVICE_ID || '', playerId: process.env.MA_PLAYER_ID || ''};
  const takeoverMode = process.env.MA_TAKEOVER_MODE || 'none';
  if (takeoverMode !== 'none' && takeoverMode !== 'stop_idle_play') throw Error('invalid_ma_takeover_mode');
  const backend = new MABackend(new MATransport(process.env.MA_WS_URL || '', process.env.MA_TOKEN || ''), target, takeoverMode);
  const config = new ConfigManager();
  const accounts = new AccountManager(config); await accounts.init();
  const auth = new AuthService(config, accounts);
  const monitor = new ConversationMonitor(accounts, config);
  const music = new MAMusicService(config, backend);
  // v1 rejects chat explicitly; no SpeechService, MinaService, player manager,
  // scheduler, DLNA receiver, indexer, or resume worker is instantiated.
  const chat = {
    status: () => ({phase: 'completed' as const, followup_until: 0, task_id: ''}),
    cancel: async () => {},
    interruptForRouting: async () => undefined,
    submit: async () => { songloft.log.info('[MA] voice_chat_unsupported'); return 'ma_voice_chat_unsupported'; },
  };
  const playback = {invalidate: () => {}, sameScope: (a: string, d: string, b: string, e: string) => a === b && d === e, setOnDeviceControl: (_cb: unknown) => {}};
  const dispatcher = new VoiceDispatcher(config, music, chat, playback);
  const router = createRouter();
  registerAccountHandlers(router, accounts, auth);
  registerAuthHandlers(router, auth, accounts);
  registerConversationHandlers(router, monitor, config);
  initConversationStream(monitor);
  monitor.registerCallback('voice_engine', message => {
    if (message.account_id === target.accountId && message.device_id === target.deviceId) dispatcher.submit(message);
  });
  const settings = await config.getConfig(); music.setEnabled(settings.voice_command_enabled === true);
  // Authentication is retained, but no restore or queue write occurs at startup.
  void auth.autoLoginAll().catch(() => songloft.log.warn('[MA] account_auto_login_failed'));
  if (settings.conversation_monitor_enabled) await monitor.start();
  return {
    async handle(req: HTTPRequest): Promise<HTTPResponse> {
      if (req.method === 'GET' && req.path === '/ma/status') {
        try { return jsonResponse({backend: 'ma', queue: await backend.status(target.accountId, target.deviceId)}); }
        catch { return jsonResponse({backend: 'ma', state: 'unknown'}, 503); }
      }
      if (req.method === 'GET' && req.path === '/ma/info') return jsonResponse({backend: 'ma', chat: 'unsupported', previous: 'strict_adjacent_queue_item', controls: ['pause','stop','resume','next','previous'], legacy_routes: 'disabled'});
      if (req.path.startsWith('/auth') || req.path.startsWith('/account') || req.path.startsWith('/conversation')) return router.handle(req);
      return jsonResponse({error: 'ma_mode_unsupported'}, 409);
    },
    async websocket(req: WebSocketRequest, socket: InboundWebSocket) {
      if (req.path === WS_CONVERSATION_PATH) return handleConversationWebSocket(req, socket);
      await socket.close(1008, 'ma_mode_unsupported');
    },
    close() { dispatcher.close(); monitor.stop(); auth.cleanup(); music.close(); },
  };
}
