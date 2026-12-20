#!/usr/bin/env bash
# Disposable GitHub runner only.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true ]] || exit 1
export TIZNAL_TEST_ORIGIN=https://notes.test:18443
echo '127.0.0.1 notes.test' | sudo tee -a /etc/hosts
sed 's/notes.home.arpa/notes.test/;s/PORT=443/PORT=18443/' deploy/podman/example.env > .env
sudo bash deploy/podman/up.sh || { sudo podman logs tiznal-edge; exit 1; }
sudo podman run --rm -e TIZNAL_DOMAIN=notes.example.org -v "$PWD/deploy/podman/Caddyfile.acme:/tmp/Caddyfile:ro" docker.io/library/caddy:2-alpine caddy validate --config /tmp/Caddyfile --adapter caddyfile
export HOME=$(mktemp -d)
mkdir -p "$HOME/.pki/nssdb" "$HOME/.local/share/pki"
sudo cat /etc/tiznal-pod/root.crt > "$HOME/ca.crt"
certutil -N --empty-password -d "sql:$HOME/.pki/nssdb"
certutil -A -n PodTest -t "C,," -d "sql:$HOME/.pki/nssdb" -i "$HOME/ca.crt"
ln -s "$HOME/.pki/nssdb" "$HOME/.local/share/pki/nssdb"
sudo cat /etc/tiznal-pod/password | BROWSER_PATH="$(command -v google-chrome)" node tests/private.js podman tiznal-app
sudo podman pod stop tiznal
sudo podman pod rm tiznal
sed -i 's/REGISTRATION=open/REGISTRATION=closed/' .env
sudo bash deploy/podman/up.sh
test "$(curl -sS --retry 5 --retry-all-errors --cacert "$HOME/ca.crt" -u "tiznal:$(sudo cat /etc/tiznal-pod/password)" -H 'X-Ink: 1' --data '{"action":"create"}' -o /dev/null -w '%{http_code}' "$TIZNAL_TEST_ORIGIN/devices")" = 403
