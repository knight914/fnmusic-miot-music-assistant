// Upstream diagnostics may contain authentication response fields. The add-on
// exposes only allowlisted state via IPC/HTTP, never upstream console output.
for(const method of ['log','info','warn','error','debug','trace','dir'])console[method]=()=>{};
process.umask(0o077);
const {startMAHost}=await import('./ma.mjs');
const app=await startMAHost();
process.send?.('ready');
const stop=()=>void app.close().then(()=>process.exit(0));
process.once('SIGTERM',stop);process.once('SIGINT',stop);
