#!/usr/bin/env bash
set -euo pipefail
engine=${1:?docker or podman}
name=tiznal-ci-$$
tmp=$(mktemp -d)
cleanup() {
  "$engine" rm -f "$name" >/dev/null 2>&1 || true
  "$engine" volume rm "$name" "$name-copy" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT
"$engine" build -t localhost/tiznal:test -f Containerfile .
openssl rand -hex 32 > "$tmp/password"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -addext subjectAltName=DNS:localhost -keyout "$tmp/key.pem" -out "$tmp/cert.pem"
auth="tiznal:$(cat "$tmp/password")"
chgrp -R 1000 "$tmp"
chmod 750 "$tmp"
chmod 640 "$tmp"/*
ready() {
  for attempt in {1..20}; do
    if curl --cacert "$tmp/cert.pem" -sf -u "$auth" "$url/" -o /dev/null; then return 0; fi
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
  curl --cacert "$tmp/cert.pem" --retry 8 --retry-connrefused --retry-delay 1 -sS "$@"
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
