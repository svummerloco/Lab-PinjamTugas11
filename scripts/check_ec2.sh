#!/usr/bin/env bash
set -euo pipefail

port="${PORT:-8000}"
if [[ ! "$port" =~ ^[0-9]{1,5}$ ]] || (( 10#$port < 1 || 10#$port > 65535 )); then
  printf '%s\n' 'PORT harus berupa angka 1–65535.' >&2
  exit 2
fi

printf 'Host: %s\n' "$(hostname)"
if [[ -r /etc/os-release ]]; then
  grep '^PRETTY_NAME=' /etc/os-release
else
  uname -srm
fi
printf '\nKapasitas filesystem root:\n'
df -h /
printf '\nStatus aplikasi pada port %s:\n' "$port"
curl --fail --silent --show-error --max-time 5 "http://127.0.0.1:$port/api/health"
printf '\n'
