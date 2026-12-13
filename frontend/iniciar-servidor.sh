#!/bin/sh
# Entrada do contêiner do frontend: sobe o servidor do Nuxt (Nitro).
# Com IP_HTTPS definido, sobe em HTTPS com um certificado autoassinado para esse IP, criado aqui
# mesmo na primeira vez (e de novo se o IP mudar). Sem domínio, o navegador avisa uma vez por
# aparelho. Sem IP_HTTPS, sobe em HTTP, como antes.
set -eu

if [ -n "${IP_HTTPS:-}" ]; then
  case "$IP_HTTPS" in
    *:*) ;; # IPv6: o openssl valida o formato
    *[!0-9.]*)
      echo "IP_HTTPS precisa ser um endereço IP (ex.: 203.0.113.10). Recebido: $IP_HTTPS" >&2
      exit 1
      ;;
  esac

  pasta="${PASTA_CERTIFICADO:-/app/frontend/certificado}"
  cert="$pasta/cert.pem"
  chave="$pasta/chave.pem"
  marca="$pasta/ip.txt"

  if [ ! -s "$cert" ] || [ ! -s "$chave" ] || [ "$(cat "$marca" 2>/dev/null || true)" != "$IP_HTTPS" ]; then
    mkdir -p "$pasta"
    config="$(mktemp)"
    cat > "$config" <<EOF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no

[dn]
CN = $IP_HTTPS

[ext]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = IP:$IP_HTTPS
EOF
    (umask 077 && openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -sha256 \
      -days 825 -config "$config" -keyout "$chave" -out "$cert")
    rm -f "$config"
    printf '%s' "$IP_HTTPS" > "$marca"
    echo "Certificado autoassinado criado para $IP_HTTPS"
  fi

  NITRO_SSL_CERT="$(cat "$cert")"
  NITRO_SSL_KEY="$(cat "$chave")"
  export NITRO_SSL_CERT NITRO_SSL_KEY
fi

exec node .output/server/index.mjs
