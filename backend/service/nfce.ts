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

/**
 * Linha da planilha que o Gerenciador de XML do emissor (Alterdata) exporta em "Exportar Excel",
 * como veio: a conferência é que decide o que vale.
 */
export interface LinhaRelatorioXml {
  /** Linha na planilha (a primeira é 1). */
  linha: number;
  /** Coluna situação: "Extraido" quando o XML já foi gravado na pasta de extração; null quando vazia. */
  situacao: string | null;
  /** Emissão eletrônica em ISO UTC (a planilha traz a hora da loja), ou null. */
  emitidaEm: string | null;
  numero: number | null;
  modelo: string | null;
  serie: number | null;
  valorTotalCentavos: number | null;
  /** Só os dígitos da chave, do tamanho que vier (pode estar errada). */
  chave: string | null;
}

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

/** Nota importada, como aparece na listagem. */
export interface ResumoNfce {
  chave: string;
  numero: number;
  serie: number;
  emitidaEm: string;
  tipoEmissao: number;
  situacao: SituacaoNfce;
  valorTotalCentavos: number;
  /** Quantidade de itens da nota. */
  itens: number;
  consumidorIdentificado: boolean;
}

/** Nota importada com itens e pagamentos (o XML não sai). */
export interface NfceDetalhada extends Omit<ResumoNfce, 'itens'> {
  lojaId: number;
  protocolo: string;
  autorizadaEm: string | null;
  canceladaEm: string | null;
  valorProdutosCentavos: number;
  descontoCentavos: number;
  tributosCentavos: number | null;
  trocoCentavos: number;
  itens: ItemNfceComProduto[];
  pagamentos: PagamentoNfce[];
}

/** Filtro da listagem: dias (AAAA-MM-DD) no fuso da loja, inclusive. */
export interface FiltroNfce {
  inicio?: string;
  fim?: string;
  limite?: number;
  deslocamento?: number;
}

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

/** Para que lado o preço do caixa diverge do preço da gôndola. */
export type DivergenciaCaixa = 'caixa_acima' | 'caixa_abaixo';

/** Item da venda mais recente do produto numa NFC-e autorizada da loja. */
export interface UltimaVendaNfce
  extends Pick<
    ItemNfce,
    'precoUnitarioCentavos' | 'quantidadeMilesimos' | 'valorBrutoCentavos' | 'descontoCentavos' | 'valorLiquidoCentavos'
  > {
  emitidaEm: string;
}

/** O que o caixa da loja própria diz do produto, ao lado da última coleta manual da gôndola. */
export interface CaixaDoProduto {
  ultimaVenda: { precoCentavos: number; vendidoEm: string; emPromocao: boolean } | null;
  vendidos7DiasMilesimos: number;
  /** Unidade do cadastro, a mesma da quantidade vendida. */
  unidade: string | null;
  gondola: { precoCentavos: number; coletadoEm: string; emPromocao: boolean } | null;
  divergencia: DivergenciaCaixa | null;
}

/** NFC-e do relatório que ainda não foi importada. */
export interface NotaFaltando {
  linha: number;
  chave: string;
  numero: number | null;
  serie: number | null;
  /** Dia da emissão (AAAA-MM-DD) no fuso da loja. */
  dia: string | null;
  valorTotalCentavos: number | null;
  /** O Gerenciador já gravou o XML na pasta de extração. */
  extraido: boolean;
}

/** Linha de NFC-e cuja chave não é uma chave de acesso válida (nota não autorizada, inutilizada...). */
export interface ChaveInvalidaNoRelatorio {
  linha: number;
  numero: number | null;
  serie: number | null;
  chave: string | null;
}

/** Nota importada cujo valor na planilha difere do valor do XML. */
export interface ValorDiferente {
  linha: number;
  chave: string;
  numero: number | null;
  serie: number | null;
  naListaCentavos: number | null;
  importadoCentavos: number;
}

/** O relatório do Gerenciador de XML conferido com as notas importadas na loja. */
export interface ConferenciaRelatorio {
  /** Dias (AAAA-MM-DD) da primeira e da última emissão da planilha. */
  periodo: { inicio: string; fim: string } | null;
  /** Linhas de NFC-e (modelo 65) da planilha. */
  naLista: number;
  importadas: number;
  /** Chave válida ainda não importada, em ordem de série e número. */
  faltando: NotaFaltando[];
  chavesInvalidas: ChaveInvalidaNoRelatorio[];
  valoresDiferentes: ValorDiferente[];
  valorNaListaCentavos: number;
  /** Valor das notas importadas, pela planilha. */
  valorImportadoNaListaCentavos: number;
  /** Valor das mesmas notas, pelos XML. */
  valorImportadoCentavos: number;
  somaConfere: boolean;
  /** Notas importadas na loja, dentro do período da planilha, que não estão nela. */
  foraDaLista: number;
}

const FORMATO_QUANTIDADE_XML = /^(\d{1,11})(?:\.(\d{1,4}))?$/;
const FORMATO_VALOR_XML = /^(\d{1,15})(?:\.(\d{1,10}))?$/;
const FORMATO_DATA_HORA_XML = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const FORMATO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const FUSO_DA_LOJA = 'America/Sao_Paulo';
const UM_DIA_MS = 86_400_000;
const MODELO_NFCE = '65';

/** Valida a chave de acesso (44 dígitos, dígito verificador módulo 11) e devolve a chave sem espaços. */
export function validarChaveAcesso(chave: string): string {
  const limpa = chave.trim();
  if (!/^\d{44}$/.test(limpa)) throw new ErroValidacao('Chave de acesso deve ter 44 dígitos');
  if (digitoVerificadorChave(limpa.slice(0, 43)) !== Number(limpa[43])) {
    throw new ErroValidacao('Dígito verificador da chave de acesso inválido');
  }
  return limpa;
}

/** Se o texto é uma chave de acesso de 44 dígitos com o dígito verificador certo (sem lançar erro). */
export function chaveAcessoValida(chave: string | null): chave is string {
  return chave !== null && /^\d{44}$/.test(chave) && digitoVerificadorChave(chave.slice(0, 43)) === Number(chave[43]);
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

/**
 * Preço unitário que o cliente pagou no caixa. Sem desconto nem acréscimo, é o vUnCom da nota: na balança,
 * o vProd sai arredondado (0,535 kg × R$ 29,90 = R$ 16,00) e dividir de volta daria R$ 29,91.
 */
export function precoPagoCentavos(
  item: Pick<ItemNfce, 'precoUnitarioCentavos' | 'quantidadeMilesimos' | 'valorBrutoCentavos' | 'valorLiquidoCentavos'>,
): number {
  if (item.valorLiquidoCentavos === item.valorBrutoCentavos) return item.precoUnitarioCentavos;
  return precoEfetivoCentavos(item.valorLiquidoCentavos, item.quantidadeMilesimos);
}

/**
 * Compara o preço cobrado no caixa com o da gôndola. Pela Lei 10.962/2004 (art. 5º), havendo
 * divergência o consumidor paga o menor dos dois.
 */
export function divergenciaCaixa(caixaCentavos: number | null, gondolaCentavos: number | null): DivergenciaCaixa | null {
  if (caixaCentavos === null || gondolaCentavos === null || caixaCentavos === gondolaCentavos) return null;
  return caixaCentavos > gondolaCentavos ? 'caixa_acima' : 'caixa_abaixo';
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
/** Chaves válidas das NFC-e (modelo 65) do relatório, na ordem da planilha e sem repetir. */
export function chavesDoRelatorio(linhas: readonly LinhaRelatorioXml[]): string[] {
  const chaves = new Set<string>();
  for (const linha of linhas) {
    if (linha.modelo === MODELO_NFCE && chaveAcessoValida(linha.chave)) chaves.add(linha.chave);
  }
  return [...chaves];
}

/**
 * Confere as NFC-e do relatório com as notas já importadas (chave → valor total pelo XML). A NF-e
 * (modelo 55) e a linha de totais ficam de fora. A soma confere quando o valor das notas importadas
 * pela planilha bate com o valor delas pelos XML.
 */
export function conferirRelatorio(
  linhas: readonly LinhaRelatorioXml[],
  importadas: ReadonlyMap<string, number>,
): Omit<ConferenciaRelatorio, 'foraDaLista'> {
  const notas = linhas.filter((linha) => linha.modelo === MODELO_NFCE);
  const faltando: NotaFaltando[] = [];
  const chavesInvalidas: ChaveInvalidaNoRelatorio[] = [];
  const valoresDiferentes: ValorDiferente[] = [];
  let quantasImportadas = 0;
  let valorImportadoNaListaCentavos = 0;
  let valorImportadoCentavos = 0;

  for (const nota of notas) {
    const { linha, chave, numero, serie, valorTotalCentavos } = nota;
    if (!chaveAcessoValida(chave)) {
      chavesInvalidas.push({ linha, numero, serie, chave });
      continue;
    }
    const importado = importadas.get(chave);
    if (importado === undefined) {
      const dia = nota.emitidaEm === null ? null : diaLocal(nota.emitidaEm);
      faltando.push({ linha, chave, numero, serie, dia, valorTotalCentavos, extraido: foiExtraido(nota.situacao) });
      continue;
    }
    quantasImportadas++;
    valorImportadoCentavos += importado;
    valorImportadoNaListaCentavos += valorTotalCentavos ?? 0;
    if (valorTotalCentavos !== importado) {
      valoresDiferentes.push({ linha, chave, numero, serie, naListaCentavos: valorTotalCentavos, importadoCentavos: importado });
    }
  }

  const dias = notas.flatMap((nota) => (nota.emitidaEm === null ? [] : [diaLocal(nota.emitidaEm)])).sort();
  return {
    periodo: dias.length === 0 ? null : { inicio: dias[0]!, fim: dias.at(-1)! },
    naLista: notas.length,
    importadas: quantasImportadas,
    faltando: faltando.sort(
      (a, b) => compararNulosNoFim(a.serie, b.serie) || compararNulosNoFim(a.numero, b.numero) || a.linha - b.linha,
    ),
    chavesInvalidas,
    valoresDiferentes,
    valorNaListaCentavos: notas.reduce((soma, nota) => soma + (nota.valorTotalCentavos ?? 0), 0),
    valorImportadoNaListaCentavos,
    valorImportadoCentavos,
    somaConfere: valorImportadoNaListaCentavos === valorImportadoCentavos,
  };
}

/** "Extraido" (com ou sem acento) é o status de XML já gravado na pasta de extração. */
function foiExtraido(situacao: string | null): boolean {
  return situacao !== null && situacao.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().startsWith('extraido');
}

function compararNulosNoFim(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

function digitoVerificadorChave(semDigito: string): number {
  let soma = 0;
  for (let posicao = 0; posicao < semDigito.length; posicao++) {
    soma += Number(semDigito[semDigito.length - 1 - posicao]) * (2 + (posicao % 8));
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}
