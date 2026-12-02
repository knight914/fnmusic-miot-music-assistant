import {startMAHost} from './ma.mjs';
process.umask(0o077);
const app=await startMAHost();
process.send?.('ready');
const stop=()=>void app.close().then(()=>process.exit(0));
process.once('SIGTERM',stop);process.once('SIGINT',stop);
