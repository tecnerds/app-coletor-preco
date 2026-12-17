import { describe, expect, it } from 'vitest';
import { nomeContemTermo, nomePorExtenso } from '../../service/abreviacoes.js';
import { termosDeBusca } from '../../service/texto.js';

/** O mesmo critério do SQL: todas as palavras digitadas precisam estar no nome. */
const acha = (nome: string, busca: string) => termosDeBusca(busca).every((termo) => nomeContemTermo(nome, termo));

describe('nomeContemTermo', () => {
  it.each([
    ['M.TODESCHINI ESPAGUETE 5 1KG', 'macarrao todeschini'],
    ['MAC. PARAFUSO OVOS 500G STA.AMALIA', 'macarrão parafuso'],
    ['BISC.WAFER MOR. 140G PANCO', 'biscoito wafer morango'],
    ['ACHOC. EM PO NESCAU 2.0 370G LATA', 'achocolatado nescau'],
    ['SAB. PROTEX 85G BALANCE', 'sabonete protex'],
    ['DET.LIQ. YPE NEUTRO 500ML', 'detergente liquido ype'],
    ['CERV. HEINEKEN S/ALC. 350ML LATA', 'cerveja heineken alcool'],
    ['REF. COROA GUARANA 2L', 'refrigerante coroa'],
    ['ACUCAR REF. 1KG GUARANI', 'açucar refinado'],
    ['SALG. KERUS BACON 80G', 'salgadinho kerus'],
    ['BISC. SALG. WIND PANCO 500G', 'biscoito salgado'],
    ['CER.MAT. NESCAU 120G NESTLE', 'cereal nescau'],
    ['CER. ITAIPAVA ZERO ALC. 350ML', 'cerveja itaipava'],
    ['SARDINHA 88 125G M. TOMATE', 'sardinha molho de tomate'],
  ])('%s é achado por "%s"', (nome, busca) => {
    expect(acha(nome, busca)).toBe(true);
  });

  it.each([
    ['BISC. VILMA 360G MAISENA', 'bisc. vilma'],
    ['BISC. VILMA 360G MAISENA', 'bisc vilma'],
    ['M.TODESCHINI PENA 500G', 'm.todeschini'],
    ['CAFÉ PILÃO 500G', 'cafe pilao'],
  ])('%s continua achado como está escrito: "%s"', (nome, busca) => {
    expect(acha(nome, busca)).toBe(true);
  });

  it.each([
    ['SARDINHA 88 125G M. TOMATE', 'macarrao'],
    ['PRATO PLAST. NADIR INFANTIL CORES REF.275', 'refrigerante'],
    ['ESC. DENTAL SORRISO TRIPLA 123 MAC.', 'macarrao'],
    ['VELA LUMINAR N.4 C/8UN', 'macarrao'],
  ])('%s não vira outra coisa: "%s" não acha', (nome, busca) => {
    expect(acha(nome, busca)).toBe(false);
  });

  it('palavra por extenso só casa pelo começo: "cola" não acha CHOC., mas "choco" acha', () => {
    expect(acha('BISC. WAFER TODDY 94G CHOC.', 'cola')).toBe(false);
    expect(acha('BISC. WAFER TODDY 94G CHOC.', 'choco')).toBe(true);
  });

  it('o que está escrito no cadastro continua casando em qualquer parte da palavra', () => {
    expect(acha('GUARANA ANTARCTICA 2L', 'tarctica')).toBe(true);
  });
});

describe('nomePorExtenso', () => {
  it('troca as abreviações, sem acento e em minúsculas', () => {
    expect(nomePorExtenso('BISC. VILMA')).toBe('biscoito vilma');
    expect(nomePorExtenso('CAFÉ PILÃO 500G')).toBe('cafe pilao 500g');
  });

  it('palavra que não é abreviação conhecida fica como está, até as que existem em todo objeto', () => {
    expect(nomePorExtenso('CONSTRUCTOR. XYZ.')).toBe('constructor. xyz.');
  });
});
