#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
fail(){ echo "$1" >&2; exit 1; }
declare -A config
while IFS= read -r line || [[ -n $line ]]; do
  [[ -z $line || $line == '#'* ]] && continue
  [[ $line =~ ^TIZNAL_(DOMAIN|BIND|PORT|TLS|REGISTRATION)=([a-z0-9.-]+)$ ]] || fail 'Invalid configuration line'
  key=${BASH_REMATCH[1]}
  [[ ! -v config[$key] ]] || fail "Duplicate $key"
  config[$key]=${BASH_REMATCH[2]}
done < .env
domain=${config[DOMAIN]:?Missing domain}
ip=${config[BIND]:?Missing bind address}
port=${config[PORT]:?Missing port}
mode=${config[TLS]:?Missing TLS mode}
registration=${config[REGISTRATION]:?Missing registration mode}
[[ $domain =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ && ${#domain} -le 253 ]] || fail 'Expected a lowercase DNS hostname'
[[ $ip =~ ^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|127\.) && $ip =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'Use a private IPv4 address'
for octet in ${ip//./ }; do [[ $octet =~ ^(0|[1-9][0-9]{0,2})$ && $octet -lt 256 ]] || fail 'Invalid IPv4'; done
[[ $port =~ ^[1-9][0-9]{0,4}$ && $port -le 65535 && $port != 80 ]] || fail 'Invalid port'
[[ $registration == open || $registration == closed ]] || fail 'Expected open or closed'
origin=https://$domain
if [[ $port != 443 ]]; then origin+=:$port; fi
file=Caddyfile
publish=(-p "$ip:$port:443")
case $mode in
 internal) ;;
 letsencrypt) file=Caddyfile.acme; publish+=(-p "$ip:80:80");;
 *) fail 'Expected internal or letsencrypt';;
esac
[[ $EUID == 0 ]] || fail 'Run as root on Linux'
state=/etc/tiznal-pod
if podman pod exists tiznal; then fail 'Pod exists. Follow the upgrade guide to replace it.'; fi
podman build -t localhost/tiznal:0.7.1 -f Containerfile .
podman pull docker.io/library/caddy:2-alpine
install -d -m 700 "$state"
if [[ ! -f $state/password ]]; then
  openssl rand -hex 32 > "$state/password"
fi
grep -qxE '[a-f0-9]{64}' "$state/password" || fail 'Invalid password file'
chown 1000:1000 "$state/password"
chmod 400 "$state/password"
install -m 644 "deploy/podman/$file" "$state/Caddyfile"
podman pod create --name tiznal "${publish[@]}"
podman run -d --pod tiznal --name tiznal-app --restart unless-stopped \
 -e TIZNAL_PROXY=1 -e TIZNAL_PUBLIC_URL="$origin" -e TIZNAL_REGISTRATION="$registration" \
 -v tiznal-notes:/data -v "$state/password:/run/tiznal/password:ro,Z" localhost/tiznal:0.7.1
podman run -d --pod tiznal --name tiznal-edge --restart unless-stopped \
 -e TIZNAL_DOMAIN="$domain" -v "$state/Caddyfile:/etc/caddy/Caddyfile:ro,Z" \
 -v tiznal-tls:/data docker.io/library/caddy:2-alpine
if [[ $mode == internal ]]; then
  for i in {1..30}; do
    if podman cp tiznal-edge:/data/caddy/pki/authorities/local/root.crt "$state/root.crt" 2>/dev/null; then break; fi
    sleep 1
  done
  podman exec tiznal-edge test -s /data/caddy/pki/authorities/local/root.crt || fail 'Check podman logs tiznal-edge'
  echo "Trust the public CA certificate at $state/root.crt"
fi
echo "Open $origin with user tiznal and the password from $state/password"
