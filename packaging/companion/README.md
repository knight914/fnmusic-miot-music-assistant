# Xiaomi Speaker MA Companion 0.1.0 — local release candidate

Read-only diagnostic for the Xiaomi Speaker MA **standalone bridge** built with the companion endpoint. Not a bridge, media player, or Supervisor app. Published bridge images and the Ingress-only app do not provide this endpoint.

## Manual installation in an isolated Home Assistant

Verify the ZIP against `SHA256SUMS`, then copy only `custom_components/xiaomi_speaker_ma_companion` into the test instance's configuration directory under `custom_components/`. Restart the test instance. In Settings → Devices & services → Add integration, select **Xiaomi Speaker MA Companion**. Provide the bridge origin and a dedicated `MIOT_COMPANION_SECRET` (64 lowercase hexadecimal characters). Protect the Home Assistant config directory and backups. Remove and recreate the entry after rotation.

Use HTTP only on literal `127.0.0.1` when both services share loopback. Otherwise use trusted private HTTPS forwarding only `GET /companion/v1/status`, with no authorization header logging. Do not expose the bridge publicly. See the [bridge repository](https://github.com/knight914/xiaomi-speaker-musicassistant-tutorial) for the original app and bridge installation paths.

The sensor shows whether the bridge could read mapped-target status, not whether the speaker is playing. `off` means the authenticated bridge could not read target status; `unavailable` means transport, authentication, or protocol failed. There are no controls.

## HACS / Marketplace status

This directory is the separate source-repository root for a future HACS **Integration** custom repository. It is not published or listed. The ZIP is for manual installation, not a tested Marketplace download. Do not add the bridge/app repository as a HACS Integration. The declared HA minimum is a candidate floor, not a compatibility claim. Do not announce an install path before the isolated Core and HACS gates pass.
