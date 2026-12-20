# Podman with a custom HTTPS domain

Use a dedicated Linux host on a trusted LAN or VPN, rootful Podman, Bash 5 and OpenSSL. Run from a reviewed checkout of v0.7.1. The installer builds locally and pulls the Caddy 2 Alpine image. It creates a new deployment, separate from the direct TLS volumes in [self-hosting](self-hosting.md). Keep the service private.

## First start

1. Give the host a stable private IPv4 address. In your private DNS, point a dedicated hostname such as `notes.example.org` to that address. Verify resolution on both devices. Restrict inbound access to trusted clients. Reserve TCP 443.
2. Copy the example and edit the domain and bind address. The configuration accepts only the five literal keys below, without quotes or spaces. It is never executed as shell code.

```sh
cp deploy/podman/example.env .env
```

```dotenv
TIZNAL_DOMAIN=notes.example.org
TIZNAL_BIND=192.168.1.25
TIZNAL_PORT=443
TIZNAL_TLS=internal
TIZNAL_REGISTRATION=open
```

3. Run the installer and verify both containers are running.

```sh
sudo bash deploy/podman/up.sh
sudo podman ps --pod
sudo openssl x509 -in /etc/tiznal-pod/root.crt -noout -fingerprint -sha256
```

4. Transfer **only** the public `/etc/tiznal-pod/root.crt` through a trusted channel. Compare its fingerprint and install it as a trusted CA on each client that you administer. A trusted root can sign other sites too. Protect the host and the `tiznal-tls` volume accordingly. Never bypass a certificate warning.
5. Open `https://notes.example.org` on both devices. Use username `tiznal` and retrieve the random gateway password privately with `sudo cat /etc/tiznal-pod/password`. Store it in a password manager. Select **Sync → Create chain → Invite device**. Join on the second device, compare fingerprints, approve and verify a sample edit in each direction.

Changing hostname or port starts separate browser storage. Back up before moving and restore verified notes only once. ZIPs contain plaintext. Enabling local encryption remains a separate choice.

## Let's Encrypt option

For an owned public DNS name, set `TIZNAL_TLS=letsencrypt` before startup. Use split DNS for private HTTPS clients. Public DNS and routing must allow the CA to reach TCP 80 on Caddy for HTTP-01 validation and renewals. Check all published A and AAAA records. Keep TCP 443 private. No application routes are configured on HTTP. If incoming validation is unavailable, use internal mode. Public issuance publishes certificate names in transparency logs. Do not select this mode for a private-only name.

Caddy manages renewal while running. Keep `tiznal-tls` across upgrades and check `sudo podman logs tiznal-edge` for issuance errors. CI validates the ACME configuration without live issuance. See [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) and [Let's Encrypt validation](https://letsencrypt.org/docs/challenge-types/).

## Administration

- Only Caddy publishes ports. The final HTTP hop stays on 127.0.0.1 inside the shared pod. Never add untrusted containers to the pod or publish port 4173. Caddy overwrites the client address header. The app checks the configured HTTPS host and browser origin.
- Set `TIZNAL_REGISTRATION=closed` after creating your chains to block new chains. Existing members can still sync and owners can approve invitations. Open registration still requires gateway authentication.
- Ten failed credential submissions from one client address within a minute temporarily throttle that address. Browser challenges without credentials do not count. Shared network addresses may share limits. The in-memory counters reset on restart.
- For restart use `sudo podman pod restart tiznal`. Verify boot behavior separately. Systemd integration is tracked in [#86](https://github.com/NeddM/tiznal/issues/86).
- For upgrades or configuration changes, stop the pod, back up `tiznal-notes` using the [volume backup procedure](self-hosting.md) with image `localhost/tiznal:0.7.1`, and protect the TLS volume, password and configuration separately. Remove the stopped pod with `sudo podman pod rm tiznal`, retain named volumes, then rerun the installer. To roll back, repeat from the previous reviewed checkout and matching backup. Do not run two servers on the same volume.
- If the pod is already present the installer stops before making changes. For a failed first start inspect both container logs and check DNS, port availability, permissions and the chosen certificate mode before recreating the pod.
