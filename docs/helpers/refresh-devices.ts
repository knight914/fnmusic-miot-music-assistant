// Offline maintenance: main container MUST be stopped. Does not start monitor/player.
import '../../miot-service/host/crypto.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createStorage } from '../../miot-service/host/storage.mjs';
import { installHostFetch } from '../../miot-service/host/fetch.mjs';
import { installSongloft } from '../../miot-service/host/songloft.mjs';
import { ConfigManager } from '../../miot-service/src/config/manager';
import { AccountManager } from '../../miot-service/src/account/manager';
import { AuthService } from '../../miot-service/src/auth/service';
const [dir, confirmation] = process.argv.slice(2);
if (!dir || !path.isAbsolute(dir) || confirmation !== 'STOPPED') throw Error('absolute_data_dir_and_STOPPED_required');
const file = path.join(dir, 'storage.json');
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const config = JSON.parse(data.config || '{}');
if (config.conversation_monitor_enabled || config.voice_command_enabled) throw Error('disable_both_switches_first');
const backup = file + '.backup-refresh-' + Date.now();
fs.copyFileSync(file, backup, fs.constants.COPYFILE_EXCL);
fs.chmodSync(backup, 0o600);
const output = console.log.bind(console);
console.log = console.warn = console.error = () => {};
const log = {info() {}, warn() {}, error() {}};
installHostFetch();
installSongloft({cfg: {}, storage: createStorage(file, log), music: {}, log});
const settings = new ConfigManager();
const manager = new AccountManager(settings);
await manager.init();
const auth = new AuthService(settings, manager);
try {
  await auth.autoLoginAll();
  const accounts = await manager.getAccounts();
  if (!accounts.length) throw Error('no_accounts');
  for (const account of accounts) {
    const client = manager.getMinaClient(account.id);
    if (!client) throw Error('account_not_authenticated');
    const devices = await (client as any).getDeviceList();
    // Upstream returns [] on some network/auth failures: never erase cached data.
    if (!Array.isArray(devices) || !devices.length) throw Error('empty_device_list_check_login_and_network');
    await manager.updateDeviceList(account.id, devices);
    for (const device of await manager.getManagedDevices(account.id)) {
      await manager.updateDeviceConfig(account.id, device.device_id, {managed: false});
    }
  }
  const safe = (await manager.getAccounts()).map(a => ({account_id: a.id, devices: a.devices.map(d => ({device_id: d.device_id, name: d.device_name, managed: d.managed}))}));
  output(JSON.stringify(safe, null, 2));
} catch {
  output('Device refresh failed; keep service stopped. Check independent Xiaomi login/network; no raw response is printed.');
  process.exitCode = 1;
} finally { auth.cleanup(); }
