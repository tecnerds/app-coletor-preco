import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localizarFrontend } from '../../infraestrutura/frontend.js';

let pasta: string;

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'localizar-frontend-'));
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(pasta, { recursive: true, force: true });
});

describe('localizarFrontend', () => {
  it('devolve o caminho absoluto da pasta que tem o 200.html', () => {
    writeFileSync(join(pasta, '200.html'), '<html></html>');

    expect(localizarFrontend(pasta, true)).toBe(resolve(pasta));
  });

  it('sem o frontend gerado, avisa no log e segue só com a API', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(localizarFrontend(pasta, false)).toBeNull();
    expect(JSON.parse(String(aviso.mock.calls[0]?.[0]))).toMatchObject({
      level: 'warn',
      event: 'frontend.nao_encontrado',
      pasta: resolve(pasta),
    });
  });

  it('quando é obrigatório, falha dizendo onde procurou e como gerar', () => {
    expect(() => localizarFrontend(pasta, true)).toThrow(resolve(pasta));
    expect(() => localizarFrontend(pasta, true)).toThrow(/npm run build/);
  });
});
