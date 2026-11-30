#!/bin/sh
# Read-only: no installation, network probes to MA/HA, secret reads or control calls.
set -u
fail=0
warn=0
ok() { printf 'OK   %s\n' "$1"; }
bad() { printf 'FAIL %s\n' "$1"; fail=$((fail + 1)); }
note() { printf 'WARN %s\n' "$1"; warn=$((warn + 1)); }
if [ "$#" -ne 0 ]; then
  printf 'Usage: sh scripts/preflight.sh\nChecks documented default paths and ports only; no secrets or arguments accepted.\n'
  exit 2
fi
[ "$(uname -s)" = Linux ] && ok 'Linux kernel reported (not proof Docker host networking works)' || bad 'Linux Docker host required'
for cmd in docker node npm git openssl; do
  if command -v "$cmd" >/dev/null 2>&1; then ok "$cmd available"; else bad "$cmd missing; install manually from official instructions"; fi
done
if command -v node >/dev/null 2>&1; then
  if node -e 'process.exit(Number(process.versions.node.split(".")[0]) === 22 ? 0 : 1)' >/dev/null 2>&1; then
    ok 'Node.js 22'
  else bad 'documented deployment requires Node.js 22'; fi
fi
if command -v docker >/dev/null 2>&1; then
  if [ "$(docker info --format '{{.OSType}}' 2>/dev/null)" = linux ]; then ok 'Docker daemon reachable, Linux engine'; else bad 'Docker daemon unavailable, inaccessible or not Linux'; fi
  names=$(docker ps -a --format '{{.Names}}' 2>/dev/null) || names=''
  case "
$names
" in *"
fnmusic-miot-ma
"*) bad 'default container name already exists; do not remove automatically';; *) ok 'default container name not reported in conflict';; esac
fi
for dir in /opt/fnmusic-miot-ma /srv/fnmusic-miot-ma; do
  if [ -e "$dir" ] || [ -L "$dir" ]; then
    note "reserved path already exists: $dir; manually confirm ownership; do not overwrite or inspect secret contents"
  else ok "reserved path absent: $dir"; fi
done
if command -v node >/dev/null 2>&1; then
  # Binding and immediately closing a loopback socket sends no request and starts no service.
  for port in 8776 19778; do
    if node --input-type=module -e 'import net from "node:net"; const s=net.createServer(); s.on("error",()=>process.exit(1)); s.listen({host:"127.0.0.1",port:Number(process.argv[1]),exclusive:true},()=>s.close());' "$port" >/dev/null 2>&1; then
      ok "loopback port $port available at check time only"
    else bad "loopback port $port unavailable or permission denied; do not stop existing services"; fi
  done
fi
note 'MA prerequisite: user must confirm manual playback on target single speaker actually produces sound'
note 'MA URL/JWT/player, network reachability, MiAir compatibility and real Xiaomi QR authentication NOT checked; no environment or token files read'
note 'No MA/HA/MiAir controls, installations, container changes, directory writes or external requests executed'
printf 'Result: %s failures, %s warnings. Warnings require human review; this is NOT deployment completion.\n' "$fail" "$warn"
[ "$fail" -eq 0 ]
