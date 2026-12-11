import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArmazenamentoImagensDisco } from '../../infraestrutura/armazenamento-imagens.js';
import { JPEG_DE_TESTE } from '../auxiliares.js';

const NOME = '123e4567-e89b-42d3-a456-426614174000.jpg';

describe('ArmazenamentoImagensDisco', () => {
  let pastaTemporaria: string;

  beforeEach(() => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'imagens-'));
  });
  afterEach(() => rmSync(pastaTemporaria, { recursive: true, force: true }));

  it('cria a pasta quando precisa, grava e lê o arquivo de volta', () => {
    const armazenamento = new ArmazenamentoImagensDisco(join(pastaTemporaria, 'dados', 'imagens'));

    armazenamento.gravar(NOME, JPEG_DE_TESTE);

    expect(armazenamento.ler(NOME)).toEqual(JPEG_DE_TESTE);
  });

  it('arquivo inexistente devolve undefined', () => {
    expect(new ArmazenamentoImagensDisco(pastaTemporaria).ler(NOME)).toBeUndefined();
  });

  it('não aceita nome com caminho', () => {
    const armazenamento = new ArmazenamentoImagensDisco(join(pastaTemporaria, 'imagens'));

    expect(() => armazenamento.gravar('../fora.jpg', JPEG_DE_TESTE)).toThrow();
    expect(armazenamento.ler('../fora.jpg')).toBeUndefined();
    expect(armazenamento.ler('sub/arquivo.jpg')).toBeUndefined();
  });
});
