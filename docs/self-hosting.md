# Private HTTPS deployment

This experimental setup serves the web app and managed relay at one HTTPS origin. Use a private, firewalled Linux host. Keep it off the public Internet. The server delivers executable client code, so only use a host you trust. Running `npm start` without configuration still uses loopback HTTP.

## Prepare the host

Choose a stable private IP and a DNS name that resolves to it on both devices. Obtain a TLS certificate from your administrator for that name. Both devices must trust the issuer. Never bypass a certificate warning. Use a dedicated hostname without other web apps.

Run these commands from the repository root in an administrative shell on Linux. Use rootful Docker or Podman with standard UID mapping. Replace the sample IP and certificate paths. Use a new secrets directory on first setup only.

```sh
engine=podman # or docker
ip=192.168.1.25
secrets=/etc/tiznal
install -d -m 750 -o root -g 1000 "$secrets"
install -m 640 -o root -g 1000 /path/to/fullchain.pem "$secrets/cert.pem"
install -m 640 -o root -g 1000 /path/to/private-key.pem "$secrets/key.pem"
(umask 077 && openssl rand -hex 32 > "$secrets/password")
chgrp 1000 "$secrets/password"
chmod 640 "$secrets/password"
"$engine" build -f Containerfile -t localhost/tiznal:private .
start_tiznal() {
  "$engine" run -d --name tiznal --restart unless-stopped \
    -p "$ip:8443:4173" -v "$1:/data" \
    -v "$secrets:/run/tiznal:ro,Z" localhost/tiznal:private
}
start_tiznal tiznal-data
```

Group 1000 can read these files. Reserve it for this service on the host or adapt permissions to an isolated service identity. Use a dedicated secrets directory because SELinux may relabel it. Limit inbound TCP 8443 to trusted clients. Store the generated password in a password manager and keep the TLS key private. Restart after renewing certificates or changing the password.

## Pair two browsers

1. Open the same address on both devices, for example `https://notes.example.org:8443`. Enter username `tiznal` and the generated password on each. This shared gateway login allows creating chains. Each chain also requires its own approved device credentials.
2. On the first device select **Sync → Create chain → Invite device**. On the second paste the invitation into **Sync** and select **Join and merge notes**. Compare fingerprints and approve on the owner. Use test notes first.
3. Edit on both devices, take one offline, edit again and reconnect. Verify both copies after a server restart. See [physical device validation](https://github.com/NeddM/tiznal/issues/57) for current test status.

A new origin starts with empty browser storage. Back up before moving. Restore a verified ZIP on one device only, then pair the others. Legacy shared-code sync is disabled on this server. Enable profile encryption separately on each device. Browser login may be cached and does not lock offline data. Revoking a device does not rotate the gateway password.

## Limits and recovery

Private mode allows 16 managed chains, a 6.5 MB request limit and the [managed collection limits](incremental.md). Apply host disk quotas and monitor free space. There is no per-user quota or request throttling. Keep a single server per volume.

Stop writes before taking a backup. Keep the archive and secrets separately in protected storage. Test restoration into a new volume with the same image. Never run two live copies of a chain. Restoring an older backup can roll back revocations and notes.

```sh
umask 077
"$engine" stop tiznal
"$engine" run --rm -v tiznal-data:/data:ro localhost/tiznal:private tar -C /data -cf - . > relay.tar
"$engine" start tiznal
# Recovery only, using a fresh volume
"$engine" run --rm -i -v tiznal-restored:/data localhost/tiznal:private tar -C /data -xf - < relay.tar
"$engine" stop tiznal
"$engine" rm tiznal
start_tiznal tiznal-restored
```

For upgrades, back up first, tag the current image for rollback, build the reviewed revision, stop and remove the old container and call `start_tiznal` with the current volume name. Reload every browser. Keep the original volume until recovery is verified. Relay backups cannot replace lost browser credentials or passphrases.

The CI smoke test runs in a disposable Linux runner with an ephemeral certificate, synthetic data and a loopback port. It does not validate LAN routing or mobile browsers.

The private CI job also runs two isolated Chrome profiles against the restored HTTPS container. A temporary browser home trusts the test CA. The scenario covers approval, bidirectional Markdown edits, offline work across restart and access denial after revocation.
