#!/usr/bin/env bash
set -euo pipefail
engine=${1:?docker or podman}
name=tiznal-ci-$$
tmp=$(mktemp -d)
cleanup() {
  "$engine" rm -f "$name" >/dev/null 2>&1 || true
  "$engine" volume rm "$name" "$name-copy" >/dev/null 2>&1 || true
  rm -rf "$tmp" "${trust:-}"
}
trap cleanup EXIT
"$engine" build -t localhost/tiznal:test -f Containerfile .
openssl rand -hex 32 > "$tmp/password"
trust=$(mktemp -d)
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=TiznalTestCA -addext basicConstraints=critical,CA:TRUE -keyout "$trust/ca.key" -out "$trust/ca.crt"
openssl req -new -newkey rsa:2048 -nodes -subj /CN=localhost -keyout "$tmp/key.pem" -out "$trust/server.csr"
printf 'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\n' > "$trust/ext"
openssl x509 -req -in "$trust/server.csr" -CA "$trust/ca.crt" -CAkey "$trust/ca.key" -CAcreateserial -days 1 -extfile "$trust/ext" -out "$tmp/cert.pem"
auth="tiznal:$(cat "$tmp/password")"
chgrp -R 1000 "$tmp"
chmod 750 "$tmp"
chmod 640 "$tmp"/*
ready() {
  for attempt in {1..20}; do
    if curl --cacert "$trust/ca.crt" -sf -u "$auth" "$url/" -o /dev/null; then return 0; fi
    sleep 1
  done
  "$engine" logs "$name"
  return 1
}
start() {
  "$engine" run -d --name "$name" -p 127.0.0.1:18443:4173 -v "$1:/data" -v "$tmp:/run/tiznal:ro" localhost/tiznal:test
  ready
}
request() {
  curl --cacert "$trust/ca.crt" --retry 8 --retry-connrefused --retry-delay 1 -sS "$@"
}
url=https://localhost:18443
start "$name"
test "$(request -o /dev/null -w '%{http_code}' "$url/")" = 401
test "$(request -o /dev/null -w '%{http_code}' -u tiznal:wrong -X POST "$url/devices")" = 401
request -fu "$auth" "$url/" | grep -q Tiznal
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 2>/dev/null | openssl pkey -pubout -outform DER | openssl base64 -A > "$tmp/pub"
token=$(openssl rand -hex 32)
actor=$(printf %s "$token" | sha256sum | cut -d' ' -f1)
packet=$(openssl rand -base64 384 | tr -d '\n')
fields="\"group\":\"$actor\",\"token\":\"$token\""
post() {
  request -fu "$auth" -H 'X-Ink: 1' -H "Origin: $url" --data "{$fields,$1}" "$url/devices"
}
post "\"action\":\"create\",\"member\":{\"id\":\"$actor\",\"publicKey\":\"$(cat "$tmp/pub")\"},\"envelope\":\"$packet\",\"body\":\"$packet\"" | grep -q rev
"$engine" restart "$name"
ready
post '"action":"pull"' | grep -Fq "$packet"
"$engine" stop "$name"
"$engine" rm "$name"
"$engine" run --rm -v "$name:/data:ro" localhost/tiznal:test tar -C /data -cf - . > "$tmp/backup.tar"
"$engine" run --rm -i -v "$name-copy:/data" localhost/tiznal:test tar -C /data -xf - < "$tmp/backup.tar"
start "$name-copy"
post '"action":"pull"' | grep -Fq "$packet"

# Only the disposable browser home trusts this run's test CA.
home="$trust/browser"
mkdir -p "$home/.pki/nssdb" "$home/.local/share/pki"
certutil -N --empty-password -d "sql:$home/.pki/nssdb"
certutil -A -n TiznalTest -t "C,," -d "sql:$home/.pki/nssdb" -i "$trust/ca.crt"
ln -s "$home/.pki/nssdb" "$home/.local/share/pki/nssdb"
chmod 711 "$trust"
chown -R "$SUDO_USER" "$home"
sudo -u "$SUDO_USER" env HOME="$home" BROWSER_PATH="$(command -v google-chrome)" node tests/private.js "$engine" "$name" < "$tmp/password"
