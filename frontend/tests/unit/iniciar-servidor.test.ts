import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// Entrada do contêiner do frontend. O `node` é trocado por um falso que só conta se recebeu o
// certificado, então o teste não sobe o servidor de verdade (o openssl é o de verdade).
const SCRIPT = fileURLToPath(new URL('../../iniciar-servidor.sh', import.meta.url))

const NODE_FALSO = `#!/bin/sh
echo "args=$*"
if [ -n "\${NITRO_SSL_CERT:-}" ] && [ -n "\${NITRO_SSL_KEY:-}" ]; then
  echo "https=sim"
  printf '%s\\n' "$NITRO_SSL_CERT" | head -n 1
  printf '%s\\n' "$NITRO_SSL_KEY" | head -n 1
else
  echo "https=nao"
fi
`

let pasta: string
let pastaCertificado: string

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'iniciar-servidor-'))
  pastaCertificado = join(pasta, 'certificado')
  mkdirSync(join(pasta, 'bin'))
  writeFileSync(join(pasta, 'bin', 'node'), NODE_FALSO)
  chmodSync(join(pasta, 'bin', 'node'), 0o755)
})

afterEach(() => {
  rmSync(pasta, { recursive: true, force: true })
})

function iniciar(ambiente: Record<string, string> = {}) {
  return spawnSync('sh', [SCRIPT], {
    cwd: pasta,
    encoding: 'utf8',
    env: {
      PATH: `${join(pasta, 'bin')}:${process.env.PATH}`,
      PASTA_CERTIFICADO: pastaCertificado,
      ...ambiente,
    },
  })
}

function textoDoCertificado(): string {
  return spawnSync('openssl', ['x509', '-in', join(pastaCertificado, 'cert.pem'), '-noout', '-text'], {
    encoding: 'utf8',
  }).stdout
}

function certificadoAtual(): string {
  return readFileSync(join(pastaCertificado, 'cert.pem'), 'utf8')
}

describe('iniciar-servidor.sh', () => {
  it('sem IP_HTTPS, sobe o Nitro em HTTP e não cria certificado', () => {
    const resultado = iniciar()

    expect(resultado.status).toBe(0)
    expect(resultado.stdout).toContain('args=.output/server/index.mjs')
    expect(resultado.stdout).toContain('https=nao')
    expect(existsSync(pastaCertificado)).toBe(false)
  })

  it('com IP_HTTPS, cria um certificado autoassinado para o IP e passa ao Nitro', () => {
    const resultado = iniciar({ IP_HTTPS: '192.168.0.10' })

    expect(resultado.status).toBe(0)
    expect(resultado.stdout).toContain('args=.output/server/index.mjs')
    expect(resultado.stdout).toContain('https=sim')
    expect(resultado.stdout).toContain('-----BEGIN CERTIFICATE-----')
    expect(resultado.stdout).toContain('-----BEGIN PRIVATE KEY-----')
    expect(textoDoCertificado()).toContain('IP Address:192.168.0.10')
    expect(textoDoCertificado()).toContain('TLS Web Server Authentication')
  })

  it('reaproveita o certificado na próxima subida com o mesmo IP', () => {
    iniciar({ IP_HTTPS: '192.168.0.10' })
    const primeiro = certificadoAtual()

    iniciar({ IP_HTTPS: '192.168.0.10' })

    expect(certificadoAtual()).toBe(primeiro)
  })

  it('gera outro certificado quando o IP muda', () => {
    iniciar({ IP_HTTPS: '192.168.0.10' })
    const primeiro = certificadoAtual()

    iniciar({ IP_HTTPS: '203.0.113.7' })

    expect(certificadoAtual()).not.toBe(primeiro)
    expect(textoDoCertificado()).toContain('IP Address:203.0.113.7')
  })

  it('recusa IP_HTTPS que não é um endereço IP', () => {
    const resultado = iniciar({ IP_HTTPS: 'meu-dominio.com.br' })

    expect(resultado.status).not.toBe(0)
    expect(resultado.stderr).toContain('IP_HTTPS')
    expect(resultado.stdout).not.toContain('args=')
  })
})
