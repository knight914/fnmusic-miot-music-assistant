// Test preload: any accidental network activity aborts the child process.
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
const deny=()=>{throw Error('offline_test_network_forbidden')};
net.Socket.prototype.connect=deny;
http.request=deny;http.get=deny;https.request=deny;https.get=deny;
globalThis.fetch=deny;
