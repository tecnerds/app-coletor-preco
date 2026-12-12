import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lerPastaXml } from '../../infraestrutura/pasta-xml.js';

describe('pasta de XML extraída do emissor', () => {
  let pasta: string;

  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'nfce-'));
  });

  afterEach(() => rmSync(pasta, { recursive: true, force: true }));

  it('lê os XMLs de todas as subpastas, com o caminho relativo como nome, e deixa de fora o que não é XML', () => {
    mkdirSync(join(pasta, 'Autorizados'));
    mkdirSync(join(pasta, 'Cancelados', '2026'), { recursive: true });
    writeFileSync(join(pasta, 'Autorizados', 'n101.xml'), '<nfeProc>101</nfeProc>');
    writeFileSync(join(pasta, 'Cancelados', '2026', 'c101.xml'), '<procEventoNFe>101</procEventoNFe>');
    writeFileSync(join(pasta, 'N102.XML'), '<nfeProc>ação</nfeProc>');
    writeFileSync(join(pasta, 'leia-me.txt'), 'não é XML');

    expect(lerPastaXml(pasta)).toEqual([
      { nome: 'Autorizados/n101.xml', conteudo: '<nfeProc>101</nfeProc>' },
      { nome: 'Cancelados/2026/c101.xml', conteudo: '<procEventoNFe>101</procEventoNFe>' },
      { nome: 'N102.XML', conteudo: '<nfeProc>ação</nfeProc>' },
    ]);
  });

  it('tira a marca BOM que o Windows grava no início do arquivo', () => {
    writeFileSync(join(pasta, 'n103.xml'), '\uFEFF<?xml version="1.0"?><nfeProc/>');

    expect(lerPastaXml(pasta)).toEqual([{ nome: 'n103.xml', conteudo: '<?xml version="1.0"?><nfeProc/>' }]);
  });

  it('pasta sem XML devolve lista vazia', () => {
    expect(lerPastaXml(pasta)).toEqual([]);
  });
});
