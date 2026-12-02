// Never log arbitrary exception text: upstream bodies may contain credentials.
const codes = ['ma_not_found','ambiguous_ma_results','unmapped_device','stale_request','player_unavailable','no_active_queue','no_previous_item','queue_changed','no_resumable_item','ma_unsupported_action','ma_timeout_unknown','ma_outcome_unknown','ma_disconnected','ma_connect_timeout','ma_auth_failed','ambiguous_custom_command','invalid_ma_uri'];
export function safeMAWarning(message) {
 const text=String(message);
 if (!text.startsWith('[VoiceDispatcher] failed=')) return '[ma-host] operation_warning';
 const error=text.slice('[VoiceDispatcher] failed='.length).replace(/^Error: /,'');
 const code=codes.includes(error)||/^ma_(?:rpc_rejected|auth_failed)_\d+$/.test(error)?error:'unknown';
 return `[ma-host] operation_warning source=VoiceDispatcher code=${code}`;
}
