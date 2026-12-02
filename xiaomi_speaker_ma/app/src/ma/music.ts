import type { ConfigManager } from '../config/manager';
import type { ConversationMessage, AIAnalysisResult } from '../types';
import { conversationQuery } from '../conversation/query';
import { AIAnalyzer } from '../voicecmd/ai_analyzer';
import { MABackend } from './backend';
import { normalizeMA, selectMACandidate } from './candidates';

// Parse only anchored music requests. Never trim a generic 歌 suffix from an
// unquoted title: it may be a real part of the title.
export function naturalMA(text: string): AIAnalysisResult | null {
  const rawText = text;
  const q = text.trim().replace(/[。！!？?]+$/, '').trim();
  const match = /^(?:我想听|播放|放一首|放首|来一首|来首|听一首|放|听)\s*(.+)$/.exec(q);
  if (!match) return null;
  const body = match[1].trim();
  // Explicitly non-music uses of 放/听 are not title requests.
  if (/^(?:一下|一会|一首|首|歌|歌曲|音乐)$/.test(body)) return null;
  if (/^(?:录音|广播|新闻|天气|故事|笑话|相声|有声书|播客|视频|电影|电视|闹钟|提醒|音量|客厅|卧室|窗帘|空调|灯|你说|我说|他说|她说)(?:$|\s|的|到|在|一|给|怎么|说|打开|关闭)/.test(body) && !/^[《「]/.test(body)) return null;
  if (/^(?:到|在|进|下)(?:桌|床|柜|面|来|去|手机|东西)/.test(body)) return null;
  if (/作者$/.test(body)) return null; // no guessing what 放…作者 means
  const playlist = /^歌单\s*(.+)$/.exec(body);
  if (playlist) return {action:'play_playlist',params:{playlist:playlist[1].trim()},confidence:'high',rawText};
  const artist = /^(?:歌手\s*)?(.+?)的(?:歌曲|歌|音乐)$/.exec(body);
  if (artist) return {action:'play_artist',params:{artist:artist[1].trim()},confidence:'high',rawText};
  const quoted = /^(?:歌曲|歌)\s*[《「](.+?)[》」]$|^[《「](.+?)[》」](?:这首歌|这首歌曲|歌曲|歌)?$/.exec(body);
  const named = /^(.+?)的[《「](.+?)[》」]$/.exec(body);
  const bounded = /^(?:歌曲|歌)\s+(.+)$|^(.+?)\s+(?:歌曲|歌)$|^(.+?)(?:这首歌曲|这首歌)$/.exec(body);
  const name = quoted ? quoted[1] || quoted[2] : bounded ? bounded[1] || bounded[2] || bounded[3] : body;
  return {action:'play_song',params:named ? {artist:named[1].trim(),name:named[2].trim()} : {name:name.trim()},confidence:'high',rawText};
}
export function fixedMA(text: string): string | undefined {
  const q = text.trim().replace(/[。！!\s]+$/, '').toLowerCase();
  if (/^(暂停|暂停播放|暂停音乐|停一下|pause)$/.test(q)) return 'pause';
  if (/^(停止|停止播放|停止音乐|别播了|stop)$/.test(q)) return 'stop';
  if (/^(?:(?:播放|放|切到|切换到|听)?上一(?:首|曲)(?:歌曲|歌|音乐)?|previous)$/.test(q)) return 'previous';
  if (/^(?:(?:播放|放|切到|切换到|听)?下一(?:首|曲)(?:歌曲|歌|音乐)?|next)$/.test(q)) return 'next';
  if (/^(继续播放|恢复播放|继续|resume)$/.test(q)) return 'resume';
}
export class MAMusicService {
  private enabled = false;
  constructor(private config: ConfigManager, private backend: MABackend, private analyzer = new AIAnalyzer(undefined, true)) {}
  setEnabled(enabled: boolean) { this.enabled = enabled; }
  cancelPendingResume(_a: string, _d: string) {}
  resumeUnmatched(_a: string, _d: string) {}
  async syncVolumeOnly(_a: string, _d: string) { throw Error('ma_unsupported_action'); }
  async fixedControlType(text: string, _chat?: boolean) { return fixedMA(text); }
  async hasFixedControl(text: string) { return !!fixedMA(text); }
  close() { this.enabled = false; this.backend.close(); }
  async handleMessage(message: ConversationMessage, options: {current?: () => boolean; skipAIAnalysis?: boolean; deferResume?: boolean; suppressAnalysisFailureHint?: () => boolean} = {}): Promise<boolean> {
    if (!this.enabled) return false;
    const current = options.current || (() => true), text = conversationQuery(message).trim();
    if (!current()) return false;
    let result: AIAnalysisResult | null = null;
    const fixed = fixedMA(text);
    if (fixed) result = {action: fixed, params: {}, confidence: 'high', rawText: text};
    if (!result) {
      // Preserve configured exact custom controls; known mixed stop/pause words
      // above take precedence. Unknown custom stop words retain stop semantics.
      const commands = await this.config.getVoiceCommands();
      const matches = commands.filter(c => c.enabled && c.keywords?.some(k => k.trim() === text));
      if (new Set(matches.map(c => c.type)).size > 1) throw Error('ambiguous_custom_command');
      if (matches[0]) result = {action: matches[0].type, params: {}, confidence: 'high', rawText: text};
    }
    if (!result) {
      result = naturalMA(text);
      // An explicit but rejected request is not handed to AI to guess again.
      if (!result && /^(?:我想听|播放|放|来首|来一首|听)/.test(text)) return false;
    }
    if (!result && !options.skipAIAnalysis) result = await this.analyzer.analyze(text, await this.config.getAIConfig(), current);
    if (!current() || !result || result.action === 'unknown' || result.confidence === 'low') return false;
    await this.execute(message, result, current); return true;
  }
  async execute(message: ConversationMessage, result: AIAnalysisResult, current: () => boolean) {
    let action = result.action, uri: string | undefined;
    if (action === 'play_artist') {
      const artist = result.params.artist?.trim() || '';
      const matches = await this.backend.search(artist, 'artist');
      if (!current()) return;
      const exact = matches.filter(x => normalizeMA(x.name) === normalizeMA(artist) && x.available !== false && (!x.provider_mappings?.length || x.provider_mappings.some(p => p.available !== false)));
      // Same-name people cannot safely be distinguished from names alone.
      const unique = [...new Map(exact.map(x => [x.uri, x])).values()];
      if (unique.length !== 1) throw Error(unique.length ? 'ambiguous_ma_artists' : 'ma_not_found');
      const tracks = await this.backend.artistTracks(unique[0]);
      if (!current()) return;
      for (const track of tracks) {
        try { uri = selectMACandidate([track], track.name, artist).uri; break; }
        catch (error) { if (!(error instanceof Error) || error.message !== 'ma_not_found') throw error; }
      }
      if (!uri) throw Error('ma_not_found');
      action = 'play';
    }
    if (action === 'play_song' || action === 'play_playlist') {
      const kind = action === 'play_song' ? 'track' : 'playlist';
      const query = kind === 'track' ? [result.params.name, result.params.artist].filter(Boolean).join(' ') : result.params.playlist || '';
      const matches = await this.backend.search(query, kind);
      if (typeof songloft !== 'undefined') songloft.log.info(`[MA] search scope=ma_providers kind=${kind} count=${matches.length}`);
      if (!current()) return;
      if (kind === 'track') {
        const title = result.params.name || '';
        try { uri = selectMACandidate(matches, title, result.params.artist).uri; }
        catch (error) {
          const split = !result.params.artist && /^(.+?)的(.+)$/.exec(title);
          if (!(error instanceof Error) || error.message !== 'ma_not_found' || !split) throw error;
          const artist = split[1].trim(), name = split[2].trim();
          const alternatives = await this.backend.search(`${name} ${artist}`, 'track');
          if (!current()) return;
          uri = selectMACandidate(alternatives, name, artist).uri;
        }
      } else {
        if (matches.length !== 1) throw Error(matches.length ? 'ambiguous_ma_results' : 'ma_not_found');
        uri = matches[0].uri;
      }
      action = 'play';
    }
    await this.backend.execute(message.account_id, message.device_id, action, {current}, uri);
  }
}
