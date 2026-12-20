#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p certs
umask 077
openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 30 \
  -keyout certs/localhost-key.pem -out certs/localhost-cert.pem \
  -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost' \
  -addext 'extendedKeyUsage=serverAuth'
