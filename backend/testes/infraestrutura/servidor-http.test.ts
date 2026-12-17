import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { Server as ServidorHttp } from 'node:http';
import { Server as ServidorHttps } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarServidorHttp } from '../../infraestrutura/servidor-http.js';

const app = express().get('/protocolo', (req, res) => {
  res.json({ protocolo: req.protocol });
});

let pasta: string;
let https: { certificado: string; chave: string };

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), 'servidor-http-'));
  https = { certificado: join(pasta, 'cert.pem'), chave: join(pasta, 'chave.pem') };
  const criado = spawnSync('openssl', [
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes',
    '-subj', '/CN=127.0.0.1', '-keyout', https.chave, '-out', https.certificado,
  ]);
  expect(criado.status).toBe(0);
});

afterAll(() => {
  rmSync(pasta, { recursive: true, force: true });
});

describe('criarServidorHttp', () => {
  it('sem certificado, responde em HTTP', async () => {
    const servidor = criarServidorHttp(app, null);

    expect(servidor).toBeInstanceOf(ServidorHttp);
    expect((await request(servidor).get('/protocolo')).body).toEqual({ protocolo: 'http' });
  });

  it('com certificado e chave, responde em HTTPS', async () => {
    const servidor = criarServidorHttp(app, https);

    expect(servidor).toBeInstanceOf(ServidorHttps);
    const resposta = await request(servidor).get('/protocolo').disableTLSCerts();
    expect(resposta.body).toEqual({ protocolo: 'https' });
  });

  it('com arquivo que não existe, falha dizendo qual é', () => {
    const ausente = join(pasta, 'nao-existe.pem');

    expect(() => criarServidorHttp(app, { ...https, certificado: ausente })).toThrow(ausente);
  });
});
