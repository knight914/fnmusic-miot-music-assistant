// MA is the sole library and queue owner. No Mina/FN playback dependencies.
export interface Transport { request(command: string, args?: Record<string, unknown>, current?: () => boolean): Promise<any>; close(): void }
export type Target = { accountId: string; deviceId: string; playerId: string };
export type Context = { current: () => boolean };
export class MABackend {
  private tails = new Map<string, Promise<unknown>>();
  constructor(private rpc: Transport, private target: Target, private takeoverMode: 'none' | 'stop_idle_play' = 'none') {
    if (takeoverMode !== 'none' && takeoverMode !== 'stop_idle_play') throw Error('invalid_ma_takeover_mode');
    if (!target.accountId || !target.deviceId || !target.playerId) throw Error('ma_mapping_required');
  }
  private check(account: string, device: string, ctx: Context) {
    if (account !== this.target.accountId || device !== this.target.deviceId) throw Error('unmapped_device');
    if (!ctx.current()) throw Error('stale_request');
  }
  async search(query: string, kind: 'track' | 'playlist' | 'artist') {
    if (!query.trim()) throw Error('empty_query');
    if (/\w+:\/\//.test(query)) throw Error('ma_library_text_query_required');
    const result = await this.rpc.request('music/search', { search_query: query, media_types: [kind], library_only: false, limit: 10 });
    return (result?.[kind === 'track' ? 'tracks' : kind === 'artist' ? 'artists' : 'playlists'] || []) as import('./candidates').MACandidate[];
  }
  async artistTracks(artist: {uri: string; item_id?: string; provider?: string}) {
    const match = /^([a-zA-Z0-9_+.-]+):\/\/artist\/(.+)$/.exec(artist.uri);
    if (!match) throw Error('invalid_ma_artist_uri');
    const tracks = await this.rpc.request('music/artists/artist_tracks', {
      item_id: artist.item_id || match[2], provider_instance_id_or_domain: artist.provider || match[1],
    });
    if (!Array.isArray(tracks)) throw Error('invalid_ma_artist_tracks');
    return tracks as import('./candidates').MACandidate[];
  }
  async status(account: string, device: string) {
    this.check(account, device, {current: () => true});
    const player = await this.rpc.request('players/get', {player_id: this.target.playerId});
    if (!player || player.available === false) throw Error('player_unavailable');
    const queue = await this.rpc.request('player_queues/get_active_queue', {player_id: this.target.playerId});
    if (!queue?.queue_id) throw Error('no_active_queue');
    return queue;
  }
  private serial<T>(run: () => Promise<T>): Promise<T> {
    // One explicit mapping in v1, hence one write lane, including synced queues.
    const previous = this.tails.get('target') || Promise.resolve();
    const next = previous.catch(() => {}).then(run);
    this.tails.set('target', next);
    void next.finally(() => { if (this.tails.get('target') === next) this.tails.delete('target'); }).catch(() => {});
    return next;
  }
  private signature(q: any) { return JSON.stringify([q.queue_id, q.current_index, q.current_item?.queue_item_id, q.items, q.shuffle_enabled]); }
  async execute(account: string, device: string, action: string, ctx: Context, uri?: string) {
    this.check(account, device, ctx);
    return this.serial(async () => {
      this.check(account, device, ctx);
      const q = await this.status(account, device);
      this.check(account, device, ctx);
      let command: string, args: Record<string, unknown> = {queue_id: q.queue_id};
      if (action === 'play') {
        if (!uri || !/^[a-zA-Z0-9_+.-]+:\/\//.test(uri)) throw Error('invalid_ma_uri');
        // Explicit opt-in for receivers needing connection teardown before replace.
        // Only the mapped standalone player is eligible; preserve all queue guards.
        if (this.takeoverMode === 'stop_idle_play') {
          if (q.queue_id !== this.target.playerId) throw Error('ma_takeover_shared_queue');
          const player = await this.rpc.request('players/get', {player_id: this.target.playerId});
          this.check(account, device, ctx);
          if (!player || player.available === false || player.synced_to || (player.group_members?.length > 1)) throw Error('ma_takeover_shared_player');
          // Never retry stop: timeout means unknown outcome. No cleanup stop later.
          await this.rpc.request('player_queues/stop', {queue_id: q.queue_id}, ctx.current);
          let idle = false;
          for (let attempt = 0; attempt < 8; attempt++) {
            this.check(account, device, ctx);
            const verified = await this.status(account, device);
            this.check(account, device, ctx);
            if (this.signature(q) !== this.signature(verified)) throw Error('queue_changed');
            if (verified.state === 'idle') { idle = true; break; }
            if (attempt < 7) await new Promise(resolve => setTimeout(resolve, 250));
          }
          if (!idle) throw Error('ma_takeover_not_idle');
        }
        command = 'player_queues/play_media'; args.media = [uri]; args.option = 'replace';
      } else if (action === 'previous') {
        // MA native previous restarts current after 5s. Use adjacent queue-item ID,
        // never seek(0) and never fall back to native previous at a boundary.
        if (!Number.isInteger(q.current_index) || q.current_index < 1) throw Error('no_previous_item');
        const items = await this.rpc.request('player_queues/items', {queue_id: q.queue_id, offset: q.current_index - 1, limit: 2});
        if (items?.length !== 2 || !items[0]?.queue_item_id || items[1]?.queue_item_id !== q.current_item?.queue_item_id) throw Error('queue_changed');
        const verified = await this.status(account, device);
        if (this.signature(q) !== this.signature(verified)) throw Error('queue_changed');
        command = 'player_queues/play_index'; args.index = items[0].queue_item_id;
      } else if (['pause', 'stop', 'next', 'resume'].includes(action)) {
        if (action === 'resume' && (!q.current_item?.queue_item_id || q.ended || !q.items)) throw Error('no_resumable_item');
        command = `player_queues/${action}`;
      } else throw Error('ma_unsupported_action');
      this.check(account, device, ctx);
      // No write retry: timeout is unknown outcome, not failure-to-execute.
      try { await this.rpc.request(command, args, ctx.current); }
      catch (error) { if ((error as Error).message === 'ma_timeout_unknown') await this.status(account, device).catch(() => {}); throw error; }
    });
  }
  close() { this.rpc.close(); }
}
