import { describe, expect, it } from 'vitest';
import { extrairChaveDoQr, nomeDaLojaDoEmitente } from '../../service/cupom.js';
import { ErroValidacao } from '../../service/erros.js';
import { chaveDe } from '../fixtures/nfce.js';

// Chave inventada: UF 33 (RJ), modelo 65 (NFC-e) e dígito verificador válido.
const CHAVE = chaveDe({ numero: 1234 });

describe('extrairChaveDoQr', () => {
  it('tira a chave da URL do QR code (versão 2, com hash no fim)', () => {
    const url = `https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode?p=${CHAVE}|2|1|000001|A1B2C3`;

    expect(extrairChaveDoQr(url)).toBe(CHAVE);
  });

  it('aceita a URL com os separadores | codificados (%7C)', () => {
    const url = `https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode?p=${CHAVE}%7C2%7C1%7CA1B2C3`;

    expect(extrairChaveDoQr(url)).toBe(CHAVE);
  });

  it('aceita a chave digitada com espaços entre os grupos', () => {
    const comEspacos = CHAVE.replace(/(\d{4})/g, '$1 ').trim();

    expect(extrairChaveDoQr(comEspacos)).toBe(CHAVE);
  });

  it('aceita a chave pura, ignorando espaços em volta', () => {
    expect(extrairChaveDoQr(`  ${CHAVE}  `)).toBe(CHAVE);
  });

  it('recusa texto sem chave de 44 dígitos', () => {
    expect(() => extrairChaveDoQr('https://exemplo.com/sem-chave')).toThrow(ErroValidacao);
    expect(() => extrairChaveDoQr('123')).toThrow(ErroValidacao);
  });

  it('recusa chave com dígito verificador errado', () => {
    const errada = CHAVE.slice(0, 43) + ((Number(CHAVE[43]) + 1) % 10);

    expect(() => extrairChaveDoQr(errada)).toThrow(/Dígito verificador/);
  });

  it('recusa nota que não é NFC-e (modelo 55)', () => {
    const nfe = chaveDe({ numero: 1234, modelo: '55' });

    expect(() => extrairChaveDoQr(nfe)).toThrow(/modelo 65/);
  });

  it('recusa cupom de outro estado (só o Rio de Janeiro, UF 33)', () => {
    const outraUf = chaveDe({ numero: 1234, uf: '35' });

    expect(() => extrairChaveDoQr(outraUf)).toThrow(/UF 33/);
  });
});

describe('nomeDaLojaDoEmitente', () => {
  it('usa o nome fantasia em caixa de título quando existe', () => {
    expect(nomeDaLojaDoEmitente({ nome: 'SUPERMERCADO VANUSA LTDA', nomeFantasia: 'VANUSA SUPERMERCADOS' })).toBe(
      'Vanusa Supermercados',
    );
  });

  it('usa a razão social sem o tipo societário quando não há nome fantasia', () => {
    expect(
      nomeDaLojaDoEmitente({
        nome: 'MERCADINHO DA ESQUINA COMERCIO DE ALIMENTOS EIRELI ME',
        nomeFantasia: null,
      }),
    ).toBe('Mercadinho da Esquina Comercio de Alimentos');
  });

  it('ignora nome fantasia vazio e tira o tipo societário', () => {
    expect(nomeDaLojaDoEmitente({ nome: 'BOM PRECO LTDA', nomeFantasia: '  ' })).toBe('Bom Preco');
  });
});
