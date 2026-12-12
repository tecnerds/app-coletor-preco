import { eanOuNulo } from './ean.js';
import { ErroValidacao } from './erros.js';

/** Partes da chave de acesso: cUF, AAMM, CNPJ do emitente, modelo, série, número e tipo de emissão. */
export interface PartesChave {
  uf: string;
  anoMes: string;
  cnpj: string;
  modelo: string;
  serie: number;
  numero: number;
  /** 1 = normal; 9 = contingência offline da NFC-e. */
  tipoEmissao: number;
}

/** Arquivo XML enviado para importação; o nome só aparece nos avisos. */
export interface ArquivoXml {
  nome: string;
  conteudo: string;
}

/** Item da NFC-e com os valores já convertidos (centavos e milésimos). */
export interface ItemNfce {
  /** nItem: posição do item na nota. */
  numero: number;
  /** cProd com 6 dígitos, como o PLU do ERP. */
  codigo: string;
  /** cEAN válido e de circulação geral; null para "SEM GTIN" e código interno. */
  ean: string | null;
  descricao: string;
  ncm: string | null;
  cfop: string | null;
  unidade: string | null;
  quantidadeMilesimos: number;
  precoUnitarioCentavos: number;
  valorBrutoCentavos: number;
  descontoCentavos: number;
  outrosCentavos: number;
  /** vProd − vDesc + vOutro: o que o cliente pagou pelo item. */
  valorLiquidoCentavos: number;
}

/** Forma de pagamento (tPag: 01 dinheiro, 03 crédito, 04 débito, 17 PIX...) e valor. */
export interface PagamentoNfce {
  forma: string;
  valorCentavos: number;
}

/** NFC-e autorizada, lida do XML do emitente (nfeProc). */
export interface NfceLida {
  chave: string;
  cnpjEmitente: string;
  nomeEmitente: string;
  numero: number;
  serie: number;
  tipoEmissao: number;
  emitidaEm: string;
  protocolo: string;
  autorizadaEm: string | null;
  itens: ItemNfce[];
  valorProdutosCentavos: number;
  descontoCentavos: number;
  valorTotalCentavos: number;
  tributosCentavos: number | null;
  pagamentos: PagamentoNfce[];
  trocoCentavos: number;
  consumidorIdentificado: boolean;
  /** XML original sem o bloco do consumidor (dest), para guardar. */
  xmlSemConsumidor: string;
  avisos: string[];
}

/** Evento de cancelamento (110111) ou de cancelamento por substituição (110112) registrado na SEFAZ. */
export interface CancelamentoNfce {
  chave: string;
  protocolo: string | null;
  canceladaEm: string;
}

export type LeituraXml =
  | { tipo: 'nota'; nota: NfceLida }
  | { tipo: 'cancelamento'; cancelamento: CancelamentoNfce }
  | { tipo: 'ignorado'; motivo: string };

export type SituacaoNfce = 'autorizada' | 'cancelada';

/** Item com o produto do cadastro a que foi ligado. */
export interface ItemNfceComProduto extends ItemNfce {
  produtoId: number;
}

/** Nota pronta para gravar; o repositório guarda o XML compactado. */
export type NovaNfce = Omit<NfceLida, 'cnpjEmitente' | 'nomeEmitente' | 'itens' | 'xmlSemConsumidor' | 'avisos'> & {
  lojaId: number;
  situacao: SituacaoNfce;
  canceladaEm: string | null;
  /** XML sem o bloco do consumidor. */
  xml: string;
  importacaoId: number;
  itens: ItemNfceComProduto[];
};

/** Nota já importada. */
export interface NfceGravada {
  lojaId: number;
  situacao: SituacaoNfce;
}

/** O que o cancelamento devolve ao estoque, item a item. */
export interface ItemVendido {
  produtoId: number;
  quantidadeMilesimos: number;
}

/** EAN que a nota traz para um produto do cadastro que estava sem EAN. */
export interface EanRecuperado {
  produtoId: number;
  codigo: string;
  nome: string;
  ean: string;
}

/** EAN da nota que não foi gravado no cadastro, com o motivo. */
export interface DivergenciaEan extends EanRecuperado {
  motivo: string;
}

export interface ArquivoIgnorado {
  arquivo: string;
  motivo: string;
}

export interface AvisoArquivo {
  arquivo: string;
  mensagem: string;
}

/** O que a importação de um lote de XMLs faria, sem gravar nada. */
export interface PreviaNfce {
  /** CNPJ das notas importadas: o da loja ou, se ela ainda não tem, o das notas do lote. */
  cnpjEmitente: string | null;
  /** A loja ainda não tem CNPJ e vai receber o das notas. */
  cnpjNovoNaLoja: boolean;
  notas: {
    novas: number;
    /** Notas novas que vêm com o cancelamento no lote: entram canceladas, sem estoque nem preço. */
    canceladas: number;
    jaImportadas: number;
    /** Cancelamentos de notas importadas antes, que voltam o estoque. */
    cancelamentosDeImportadas: number;
  };
  /** Dias (no fuso da loja) da primeira e da última nota nova. */
  periodo: { inicio: string; fim: string } | null;
  valorTotalCentavos: number;
  itens: number;
  produtos: { existentes: number; novos: number };
  eansRecuperados: EanRecuperado[];
  ncmsPreenchidos: number;
  divergencias: DivergenciaEan[];
  /** Números que faltam em cada série entre as notas da loja no lote (XML que não veio). */
  numerosFaltando: { serie: number; de: number; ate: number }[];
  ignorados: ArquivoIgnorado[];
  avisos: AvisoArquivo[];
}

export interface ResultadoImportacaoNfce {
  /** Null quando o lote não trouxe nada novo. */
  importacaoId: number | null;
  notas: number;
  canceladas: number;
  cancelamentos: number;
  produtosCriados: number;
  movimentos: number;
  coletas: number;
  eansRecuperados: number;
  ncmsPreenchidos: number;
}

const FORMATO_QUANTIDADE_XML = /^(\d{1,11})(?:\.(\d{1,4}))?$/;
const FORMATO_VALOR_XML = /^(\d{1,15})(?:\.(\d{1,10}))?$/;
const FORMATO_DATA_HORA_XML = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const FORMATO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const FUSO_DA_LOJA = 'America/Sao_Paulo';
const UM_DIA_MS = 86_400_000;

/** Valida a chave de acesso (44 dígitos, dígito verificador módulo 11) e devolve a chave sem espaços. */
export function validarChaveAcesso(chave: string): string {
  const limpa = chave.trim();
  if (!/^\d{44}$/.test(limpa)) throw new ErroValidacao('Chave de acesso deve ter 44 dígitos');
  if (digitoVerificadorChave(limpa.slice(0, 43)) !== Number(limpa[43])) {
    throw new ErroValidacao('Dígito verificador da chave de acesso inválido');
  }
  return limpa;
}

export function decomporChave(chave: string): PartesChave {
  const valida = validarChaveAcesso(chave);
  return {
    uf: valida.slice(0, 2),
    anoMes: valida.slice(2, 6),
    cnpj: valida.slice(6, 20),
    modelo: valida.slice(20, 22),
    serie: Number(valida.slice(22, 25)),
    numero: Number(valida.slice(25, 34)),
    tipoEmissao: Number(valida[34]),
  };
}

/** Quantidade do XML (qCom, até 4 casas) em milésimos; a quarta casa é arredondada (meio para cima). */
export function milesimosDoXml(texto: string): { milesimos: number; arredondado: boolean } {
  const partes = FORMATO_QUANTIDADE_XML.exec(texto.trim());
  if (!partes) throw new ErroValidacao(`Quantidade inválida no XML: ${texto}`);
  const [, inteiros = '0', decimais = ''] = partes;
  const casas = decimais.padEnd(4, '0');
  const milesimos = Number(inteiros) * 1000 + Number(casas.slice(0, 3)) + (Number(casas[3]) >= 5 ? 1 : 0);
  if (milesimos <= 0) throw new ErroValidacao(`Quantidade deve ser maior que zero no XML: ${texto}`);
  return { milesimos, arredondado: casas[3] !== '0' };
}

/** Valor do XML (até 10 casas) em centavos; da terceira casa em diante é arredondado (meio para cima). */
export function centavosDoXml(texto: string): { centavos: number; arredondado: boolean } {
  const partes = FORMATO_VALOR_XML.exec(texto.trim());
  if (!partes) throw new ErroValidacao(`Valor inválido no XML: ${texto}`);
  const [, inteiros = '0', decimais = ''] = partes;
  const casas = decimais.padEnd(3, '0');
  const centavos = Number(inteiros) * 100 + Number(casas.slice(0, 2)) + (Number(casas[2]) >= 5 ? 1 : 0);
  return { centavos, arredondado: /[1-9]/.test(casas.slice(2)) };
}

/** Preço por unidade que o cliente pagou: valor líquido do item ÷ quantidade, arredondado ao centavo. */
export function precoEfetivoCentavos(liquidoCentavos: number, quantidadeMilesimos: number): number {
  // Conta inteira com arredondamento meio para cima: round(liquido × 1000 ÷ milesimos).
  return Math.floor((liquidoCentavos * 2000 + quantidadeMilesimos) / (2 * quantidadeMilesimos));
}

/** GTIN do item (cEAN), ou null para "SEM GTIN", código inválido e código de uso interno (começa com 2). */
export function eanDoXml(codigo: string | null | undefined): string | null {
  const ean = eanOuNulo(codigo);
  if (ean === null) return null;
  // Prefixo 2 em EAN-13 e GTIN-12 é de circulação restrita (balança, uso interno da loja).
  if ((ean.length === 13 || ean.length === 12) && ean.startsWith('2')) return null;
  return ean;
}

/** Data e hora do XML (sempre com fuso, como `2026-11-01T09:17:16-03:00`) em ISO UTC. */
export function instanteDoXml(texto: string): string {
  const limpo = texto.trim();
  const data = new Date(limpo);
  if (!FORMATO_DATA_HORA_XML.test(limpo) || Number.isNaN(data.getTime())) {
    throw new ErroValidacao(`Data e hora inválidas no XML: ${texto}`);
  }
  return data.toISOString();
}

/** Dia (AAAA-MM-DD) de um instante em UTC no fuso da loja. */
export function diaLocal(isoUtc: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_DA_LOJA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(isoUtc));
}

/** Início e fim (exclusivo), em ISO UTC, de um dia (AAAA-MM-DD) no fuso da loja. */
export function limitesDoDia(dia: string): { inicio: string; fim: string } {
  const partes = FORMATO_DIA.exec(dia);
  const meiaNoiteUtc = partes ? new Date(Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]))) : null;
  if (!meiaNoiteUtc || meiaNoiteUtc.toISOString().slice(0, 10) !== dia) {
    throw new ErroValidacao(`Dia inválido: ${dia} (use AAAA-MM-DD)`);
  }
  const seguinteUtc = new Date(meiaNoiteUtc.getTime() + UM_DIA_MS);
  return { inicio: meiaNoiteNoFuso(meiaNoiteUtc), fim: meiaNoiteNoFuso(seguinteUtc) };
}

/** CNPJ escrito como nos documentos: 11.222.333/0001-81. */
export function formatarCnpj(cnpj: string): string {
  return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

/** Intervalos de números que faltam em cada série, entre o menor e o maior número presentes. */
export function numerosFaltando(
  notas: readonly { serie: number; numero: number }[],
): { serie: number; de: number; ate: number }[] {
  const porSerie = new Map<number, Set<number>>();
  for (const { serie, numero } of notas) {
    const numeros = porSerie.get(serie) ?? new Set<number>();
    numeros.add(numero);
    porSerie.set(serie, numeros);
  }

  const faltando: { serie: number; de: number; ate: number }[] = [];
  for (const serie of [...porSerie.keys()].sort((a, b) => a - b)) {
    const numeros = [...porSerie.get(serie)!].sort((a, b) => a - b);
    for (let i = 1; i < numeros.length; i++) {
      const anterior = numeros[i - 1]!;
      const atual = numeros[i]!;
      if (atual - anterior > 1) faltando.push({ serie, de: anterior + 1, ate: atual - 1 });
    }
  }
  return faltando;
}

// Meia-noite, no fuso da loja, do dia que começa nesta meia-noite UTC.
function meiaNoiteNoFuso(meiaNoiteUtc: Date): string {
  return new Date(meiaNoiteUtc.getTime() - deslocamentoDoFuso(meiaNoiteUtc)).toISOString();
}

/** Diferença, em ms, entre a hora da loja e a hora UTC neste instante (São Paulo: −3 h). */
function deslocamentoDoFuso(instante: Date): number {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO_DA_LOJA,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instante);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find((parte) => parte.type === tipo)?.value);
  const comoUtc = Date.UTC(valor('year'), valor('month') - 1, valor('day'), valor('hour'), valor('minute'), valor('second'));
  return comoUtc - instante.getTime();
}

// Módulo 11 com pesos de 2 a 9, da direita para a esquerda; resto 0 ou 1 dá dígito 0.
function digitoVerificadorChave(semDigito: string): number {
  let soma = 0;
  for (let posicao = 0; posicao < semDigito.length; posicao++) {
    soma += Number(semDigito[semDigito.length - 1 - posicao]) * (2 + (posicao % 8));
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}
