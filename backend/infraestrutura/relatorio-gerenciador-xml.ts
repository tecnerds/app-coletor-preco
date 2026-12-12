import { ErroValidacao } from '../service/erros.js';
import type { LinhaRelatorioXml } from '../service/nfce.js';
import type { LeitorRelatorioXmlPorta } from '../service/portas/nfce.js';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const MENSAGEM_NAO_XLS = 'Arquivo não é uma planilha do Excel 97 (.xls)';
const MENSAGEM_CORROMPIDA = 'Planilha do Excel 97 (.xls) corrompida ou incompleta';
const MENSAGEM_SEM_CABECALHO =
  'A planilha não parece o relatório do Gerenciador de XML: não achei o cabeçalho com a coluna da chave';

const ASSINATURA_OLE2 = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const FIM_DE_CADEIA = 0xfffffffe;
const SETOR_ESPECIAL_MINIMO = 0xfffffffa; // a partir daqui são marcas (livre, fim, FAT, DIFAT)
const TAMANHO_ENTRADA_DIRETORIO = 128;

/** Fuso da loja: UTC-03:00 fixo (o Brasil não tem horário de verão desde 2019). */
const DESLOCAMENTO_FUSO_MS = 3 * 3600 * 1000;
const MS_DATA_BASE_EXCEL = Date.UTC(1899, 11, 30);

type Valor = string | number | null;

/**
 * Lê a planilha que o Alterdata Shop exporta em Contador > Gerenciador de XML > "Exportar Excel":
 * arquivo Excel 97 (BIFF8 dentro de um container OLE2), sem nenhuma biblioteca externa.
 */
export class LeitorRelatorioXls implements LeitorRelatorioXmlPorta {
  ler(planilha: Uint8Array): LinhaRelatorioXml[] {
    if (planilha.length > TAMANHO_MAXIMO) throw new ErroValidacao('Planilha maior que 10 MB');
    const workbook = extrairWorkbook(planilha);
    const linhas = lerPrimeiraPlanilha(workbook);
    return montarLinhas(linhas);
  }
}

// --- OLE2 -----------------------------------------------------------------------------------

function corrompida(): never {
  throw new ErroValidacao(MENSAGEM_CORROMPIDA);
}

function visao(dados: Uint8Array): DataView {
  return new DataView(dados.buffer, dados.byteOffset, dados.byteLength);
}

function juntar(partes: Uint8Array[], tamanho: number): Uint8Array {
  const saida = new Uint8Array(partes.length * (partes[0]?.length ?? 0));
  partes.forEach((parte, i) => saida.set(parte, i * parte.length));
  return saida.subarray(0, tamanho);
}

function extrairWorkbook(arquivo: Uint8Array): Uint8Array {
  if (arquivo.length < 512 || !ASSINATURA_OLE2.every((byte, i) => arquivo[i] === byte)) {
    throw new ErroValidacao(MENSAGEM_NAO_XLS);
  }
  const cab = visao(arquivo);
  const deslocamentoSetor = cab.getUint16(30, true);
  const deslocamentoMini = cab.getUint16(32, true);
  if (deslocamentoSetor < 7 || deslocamentoSetor > 16 || deslocamentoMini > deslocamentoSetor) corrompida();
  const tamanhoSetor = 1 << deslocamentoSetor;
  const tamanhoMini = 1 << deslocamentoMini;
  const corteMini = cab.getUint32(56, true);

  const setor = (numero: number): Uint8Array => {
    const inicio = (numero + 1) * tamanhoSetor;
    if (numero >= SETOR_ESPECIAL_MINIMO || inicio + tamanhoSetor > arquivo.length) corrompida();
    return arquivo.subarray(inicio, inicio + tamanhoSetor);
  };
  const maximoSetores = Math.ceil(arquivo.length / tamanhoSetor) + 1;

  // DIFAT: 109 entradas no cabeçalho e depois a cadeia de setores DIFAT.
  const setoresFat: number[] = [];
  for (let i = 0; i < 109; i++) {
    const numero = cab.getUint32(76 + i * 4, true);
    if (numero < SETOR_ESPECIAL_MINIMO) setoresFat.push(numero);
  }
  let proximoDifat = cab.getUint32(68, true);
  let voltas = 0;
  while (proximoDifat < SETOR_ESPECIAL_MINIMO) {
    if (++voltas > maximoSetores) corrompida();
    const difat = visao(setor(proximoDifat));
    const entradas = tamanhoSetor / 4 - 1;
    for (let i = 0; i < entradas; i++) {
      const numero = difat.getUint32(i * 4, true);
      if (numero < SETOR_ESPECIAL_MINIMO) setoresFat.push(numero);
    }
    proximoDifat = difat.getUint32(entradas * 4, true);
  }

  const fat: number[] = [];
  for (const numero of setoresFat) {
    const v = visao(setor(numero));
    for (let i = 0; i < tamanhoSetor; i += 4) fat.push(v.getUint32(i, true));
  }

  const cadeia = (inicio: number, tabela: number[]): number[] => {
    const numeros: number[] = [];
    let atual = inicio;
    while (atual < SETOR_ESPECIAL_MINIMO) {
      if (numeros.length > maximoSetores * 64 || atual >= tabela.length) corrompida();
      numeros.push(atual);
      atual = tabela[atual] as number;
    }
    return numeros;
  };

  const lerStream = (inicio: number, tamanho: number): Uint8Array =>
    juntar(
      cadeia(inicio, fat).map((numero) => setor(numero)),
      tamanho,
    );

  // Diretório
  const diretorio = lerStream(cab.getUint32(48, true), maximoSetores * tamanhoSetor);
  interface Entrada {
    nome: string;
    tipo: number;
    inicio: number;
    tamanho: number;
  }
  const entradas: Entrada[] = [];
  for (let base = 0; base + TAMANHO_ENTRADA_DIRETORIO <= diretorio.length; base += TAMANHO_ENTRADA_DIRETORIO) {
    const v = visao(diretorio.subarray(base, base + TAMANHO_ENTRADA_DIRETORIO));
    const bytesNome = Math.min(Math.max(v.getUint16(64, true) - 2, 0), 62);
    entradas.push({
      nome: new TextDecoder('utf-16le').decode(diretorio.subarray(base, base + bytesNome)),
      tipo: v.getUint8(66),
      inicio: v.getUint32(116, true),
      tamanho: v.getUint32(120, true),
    });
  }

  const nomeIgual = (entrada: Entrada, nome: string) => entrada.tipo === 2 && entrada.nome.toLowerCase() === nome;
  const entrada = entradas.find((e) => nomeIgual(e, 'workbook'));
  if (entrada === undefined) {
    // Só "Book": Excel 95 ou anterior (BIFF5). Em qualquer caso, não é o formato esperado.
    throw new ErroValidacao(MENSAGEM_NAO_XLS);
  }

  if (entrada.tamanho >= corteMini) return lerStream(entrada.inicio, entrada.tamanho);

  // Stream pequeno: mora no mini stream, guardado dentro da entrada raiz.
  const raiz = entradas.find((e) => e.tipo === 5);
  if (raiz === undefined) corrompida();
  const miniStream = lerStream(raiz.inicio, raiz.tamanho);
  const bytesMiniFat = lerStream(cab.getUint32(60, true), cab.getUint32(64, true) * tamanhoSetor);
  const miniFatVisao = visao(bytesMiniFat);
  const miniFat: number[] = [];
  for (let i = 0; i + 4 <= bytesMiniFat.length; i += 4) miniFat.push(miniFatVisao.getUint32(i, true));
  const partes = cadeia(entrada.inicio, miniFat).map((numero) => {
    const inicio = numero * tamanhoMini;
    if (inicio + tamanhoMini > miniStream.length) corrompida();
    return miniStream.subarray(inicio, inicio + tamanhoMini);
  });
  return juntar(partes, entrada.tamanho);
}

// --- BIFF8 ----------------------------------------------------------------------------------

const REG_BOF = 0x0809;
const REG_EOF = 0x000a;
const REG_BOUNDSHEET = 0x0085;
const REG_SST = 0x00fc;
const REG_CONTINUE = 0x003c;
const REG_LABELSST = 0x00fd;
const REG_LABEL = 0x0204;
const REG_NUMBER = 0x0203;
const REG_RK = 0x027e;
const REG_MULRK = 0x00bd;
const REG_FORMULA = 0x0006;
const REG_STRING = 0x0207;

interface Registro {
  tipo: number;
  dados: Uint8Array;
}

/** Percorre os registros (4 bytes de cabeçalho + dados) a partir de um deslocamento. */
function* registros(workbook: Uint8Array, inicio: number): Generator<Registro> {
  let posicao = inicio;
  while (posicao + 4 <= workbook.length) {
    const v = visao(workbook);
    const tipo = v.getUint16(posicao, true);
    const tamanho = v.getUint16(posicao + 2, true);
    if (posicao + 4 + tamanho > workbook.length) corrompida();
    yield { tipo, dados: workbook.subarray(posicao + 4, posicao + 4 + tamanho) };
    posicao += 4 + tamanho;
  }
}

/** Lê strings do SST, que pode estar espalhado em vários segmentos (SST + CONTINUE). */
class CursorSegmentos {
  private segmento = 0;
  private posicao = 0;
  private readonly segmentos: Uint8Array[];

  constructor(segmentos: Uint8Array[]) {
    this.segmentos = segmentos;
  }

  get fim(): boolean {
    while (this.segmento < this.segmentos.length && this.posicao >= (this.segmentos[this.segmento]?.length ?? 0)) {
      this.segmento++;
      this.posicao = 0;
    }
    return this.segmento >= this.segmentos.length;
  }

  private avancarSegmento(): void {
    this.segmento++;
    this.posicao = 0;
    if (this.segmento >= this.segmentos.length) corrompida();
  }

  byte(): number {
    if (this.fim) corrompida();
    return (this.segmentos[this.segmento] as Uint8Array)[this.posicao++] as number;
  }

  u16(): number {
    return this.byte() | (this.byte() << 8);
  }

  u32(): number {
    return (this.u16() | (this.u16() << 16)) >>> 0;
  }

  pular(quantidade: number): void {
    while (quantidade > 0) {
      if (this.fim) corrompida();
      const atual = this.segmentos[this.segmento] as Uint8Array;
      const passo = Math.min(quantidade, atual.length - this.posicao);
      this.posicao += passo;
      quantidade -= passo;
    }
  }

  /** Quantos bytes ainda há no segmento atual. */
  get restanteNoSegmento(): number {
    const atual = this.segmentos[this.segmento];
    return atual === undefined ? 0 : atual.length - this.posicao;
  }

  /** Lê `quantidade` caracteres; ao cruzar um CONTINUE, o primeiro byte do novo segmento são as opções. */
  caracteres(quantidade: number, largoInicial: boolean): string {
    let largo = largoInicial;
    let texto = '';
    let faltam = quantidade;
    while (faltam > 0) {
      if (this.restanteNoSegmento === 0) {
        this.avancarSegmento();
        largo = (this.byte() & 0x01) !== 0;
        continue;
      }
      const porCaractere = largo ? 2 : 1;
      const cabem = Math.min(faltam, Math.floor(this.restanteNoSegmento / porCaractere));
      if (cabem === 0) corrompida();
      for (let i = 0; i < cabem; i++) texto += String.fromCharCode(largo ? this.u16() : this.byte());
      faltam -= cabem;
    }
    return texto;
  }
}

/** Lê uma string com cabeçalho do SST (cch, opções, rich text, fonético) a partir do cursor. */
function lerStringSst(cursor: CursorSegmentos): string {
  const comprimento = cursor.u16();
  const opcoes = cursor.byte();
  const rich = (opcoes & 0x08) !== 0;
  const fonetico = (opcoes & 0x04) !== 0;
  const formatacoes = rich ? cursor.u16() : 0;
  const bytesFonetico = fonetico ? cursor.u32() : 0;
  const texto = cursor.caracteres(comprimento, (opcoes & 0x01) !== 0);
  cursor.pular(formatacoes * 4 + bytesFonetico);
  return texto;
}

function lerSst(segmentos: Uint8Array[]): string[] {
  const primeiro = segmentos[0];
  if (primeiro === undefined || primeiro.length < 8) return [];
  const unicos = visao(primeiro).getUint32(4, true);
  const cursor = new CursorSegmentos([primeiro.subarray(8), ...segmentos.slice(1)]);
  const textos: string[] = [];
  for (let i = 0; i < unicos && !cursor.fim; i++) textos.push(lerStringSst(cursor));
  return textos;
}

/** Texto de um registro LABEL/STRING: cch (2 bytes), opções (1 byte) e caracteres, em um só registro. */
function lerTextoSimples(dados: Uint8Array, inicio: number): string {
  if (inicio + 3 > dados.length) return '';
  const comprimento = visao(dados).getUint16(inicio, true);
  const largo = ((dados[inicio + 2] as number) & 0x01) !== 0;
  const bytes = dados.subarray(inicio + 3, inicio + 3 + comprimento * (largo ? 2 : 1));
  return new TextDecoder(largo ? 'utf-16le' : 'latin1').decode(bytes);
}

function decodificarRk(rk: number): number {
  let valor: number;
  if ((rk & 0x02) !== 0) {
    valor = rk >> 2; // inteiro de 30 bits com sinal
  } else {
    const buffer = new DataView(new ArrayBuffer(8));
    buffer.setUint32(4, (rk & 0xfffffffc) >>> 0, true); // só os 32 bits mais significativos do double
    valor = buffer.getFloat64(0, true);
  }
  return (rk & 0x01) !== 0 ? valor / 100 : valor;
}

/** Matriz de células da primeira planilha: `linhas[linha][coluna]`. */
function lerPrimeiraPlanilha(workbook: Uint8Array): Map<number, Map<number, Valor>> {
  const geral = registros(workbook, 0);
  const primeiro = geral.next().value;
  if (primeiro === undefined || primeiro.tipo !== REG_BOF || primeiro.dados.length < 4) {
    throw new ErroValidacao(MENSAGEM_NAO_XLS);
  }
  if (visao(primeiro.dados).getUint16(0, true) !== 0x0600) throw new ErroValidacao(MENSAGEM_NAO_XLS);

  let deslocamentoPlanilha: number | null = null;
  let segmentosSst: Uint8Array[] | null = null;
  let emSst = false;
  for (const registro of geral) {
    if (registro.tipo === REG_EOF) break;
    if (registro.tipo === REG_CONTINUE && emSst) {
      segmentosSst?.push(registro.dados);
      continue;
    }
    emSst = registro.tipo === REG_SST;
    if (registro.tipo === REG_SST) segmentosSst = [registro.dados];
    if (registro.tipo === REG_BOUNDSHEET && deslocamentoPlanilha === null && registro.dados.length >= 4) {
      deslocamentoPlanilha = visao(registro.dados).getUint32(0, true);
    }
  }
  if (deslocamentoPlanilha === null || deslocamentoPlanilha >= workbook.length) {
    throw new ErroValidacao('A planilha do Excel não tem nenhuma aba');
  }
  const textos = segmentosSst === null ? [] : lerSst(segmentosSst);

  const celulas = new Map<number, Map<number, Valor>>();
  const guardar = (linha: number, coluna: number, valor: Valor) => {
    let colunas = celulas.get(linha);
    if (colunas === undefined) celulas.set(linha, (colunas = new Map()));
    colunas.set(coluna, valor);
  };

  const planilha = registros(workbook, deslocamentoPlanilha);
  const bofPlanilha = planilha.next().value;
  if (bofPlanilha?.tipo !== REG_BOF) corrompida();
  let profundidade = 1; // BOF aninhados (gráficos, por exemplo) são ignorados
  let formulaTexto: { linha: number; coluna: number } | null = null;
  for (const { tipo, dados } of planilha) {
    if (tipo === REG_BOF) profundidade++;
    if (tipo === REG_EOF && --profundidade === 0) break;
    if (profundidade !== 1 || dados.length < 4) continue;
    const v = visao(dados);
    const linha = v.getUint16(0, true);
    switch (tipo) {
      case REG_LABELSST:
        if (dados.length >= 10) guardar(linha, v.getUint16(2, true), textos[v.getUint32(6, true)] ?? null);
        break;
      case REG_LABEL:
        guardar(linha, v.getUint16(2, true), lerTextoSimples(dados, 6));
        break;
      case REG_NUMBER:
        if (dados.length >= 14) guardar(linha, v.getUint16(2, true), v.getFloat64(6, true));
        break;
      case REG_RK:
        if (dados.length >= 10) guardar(linha, v.getUint16(2, true), decodificarRk(v.getUint32(6, true)));
        break;
      case REG_MULRK: {
        const primeiraColuna = v.getUint16(2, true);
        const quantidade = Math.floor((dados.length - 6) / 6);
        for (let i = 0; i < quantidade; i++) guardar(linha, primeiraColuna + i, decodificarRk(v.getUint32(4 + i * 6 + 2, true)));
        break;
      }
      case REG_FORMULA: {
        if (dados.length < 14) break;
        const coluna = v.getUint16(2, true);
        if (v.getUint16(12, true) !== 0xffff) {
          guardar(linha, coluna, v.getFloat64(6, true));
        } else if (dados[6] === 0) {
          formulaTexto = { linha, coluna }; // o texto vem no registro STRING seguinte
        }
        break;
      }
    }
    if (tipo === REG_STRING && formulaTexto !== null) {
      guardar(formulaTexto.linha, formulaTexto.coluna, lerTextoSimples(dados, 0));
      formulaTexto = null;
    }
  }
  return celulas;
}

// --- Relatório ------------------------------------------------------------------------------

function normalizar(valor: Valor | undefined): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

interface Colunas {
  situacao: number | undefined;
  emissaoEletronica: number | undefined;
  numero: number;
  modelo: number | undefined;
  serie: number | undefined;
  valorTotal: number | undefined;
  chave: number;
}

function procurarCabecalho(linhas: Map<number, Map<number, Valor>>): { linha: number; colunas: Colunas } | null {
  for (const numeroLinha of [...linhas.keys()].sort((a, b) => a - b)) {
    const nomes = new Map<number, string>();
    for (const [coluna, valor] of linhas.get(numeroLinha) ?? []) nomes.set(coluna, normalizar(valor));
    // O título pode vir completo ("Número documento fiscal", "Chave acesso"): vale o texto que começa com o nome.
    const coluna = (nome: string): number | undefined =>
      [...nomes].find(([, texto]) => texto === nome || texto.startsWith(`${nome} `))?.[0];

    const chave = coluna('chave');
    const numero = coluna('numero');
    if (chave === undefined || numero === undefined) continue;
    const emissaoEletronica = coluna('emissao eletronica');
    // A coluna da situação vem sem título, logo antes da emissão eletrônica.
    const antesDaEmissao = emissaoEletronica === undefined ? undefined : emissaoEletronica - 1;
    return {
      linha: numeroLinha,
      colunas: {
        situacao:
          coluna('situacao') ?? (antesDaEmissao !== undefined && (nomes.get(antesDaEmissao) ?? '') === '' ? antesDaEmissao : undefined),
        emissaoEletronica,
        numero,
        modelo: coluna('modelo'),
        serie: coluna('serie'),
        valorTotal: coluna('valor total'),
        chave,
      },
    };
  }
  return null;
}

function montarLinhas(linhas: Map<number, Map<number, Valor>>): LinhaRelatorioXml[] {
  const cabecalho = procurarCabecalho(linhas);
  if (cabecalho === null) throw new ErroValidacao(MENSAGEM_SEM_CABECALHO);
  const { colunas } = cabecalho;

  const resultado: LinhaRelatorioXml[] = [];
  for (const numeroLinha of [...linhas.keys()].sort((a, b) => a - b)) {
    if (numeroLinha <= cabecalho.linha) continue;
    const celulas = linhas.get(numeroLinha) as Map<number, Valor>;
    const celula = (coluna: number | undefined): Valor => (coluna === undefined ? null : (celulas.get(coluna) ?? null));
    if (![...celulas.values()].some((valor) => valor !== null && String(valor).trim() !== '')) continue;

    resultado.push({
      linha: numeroLinha + 1,
      situacao: textoOuNulo(celula(colunas.situacao)),
      emitidaEm: instanteDaCelula(celula(colunas.emissaoEletronica)),
      numero: inteiroOuNulo(celula(colunas.numero)),
      modelo: textoOuNulo(celula(colunas.modelo)),
      serie: inteiroOuNulo(celula(colunas.serie)),
      valorTotalCentavos: centavosOuNulo(celula(colunas.valorTotal)),
      chave: digitosOuNulo(celula(colunas.chave)),
    });
  }
  return resultado;
}

function textoOuNulo(valor: Valor): string | null {
  if (valor === null) return null;
  const texto = typeof valor === 'number' ? numeroComoTexto(valor) : valor.trim();
  return texto === '' ? null : texto;
}

function numeroComoTexto(valor: number): string {
  return Number.isInteger(valor) ? valor.toFixed(0) : String(valor);
}

function inteiroOuNulo(valor: Valor): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) ? Math.round(valor) : null;
  const texto = (valor ?? '').trim();
  return /^-?\d+$/.test(texto) ? Number(texto) : null;
}

function centavosOuNulo(valor: Valor): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) ? Math.round(valor * 100) : null;
  const limpo = (valor ?? '').replace(/R\$|\s/g, '');
  if (limpo === '') return null;
  const normalizado = limpo.includes(',') ? limpo.replaceAll('.', '').replace(',', '.') : limpo;
  const numero = /^-?\d+(\.\d+)?$/.test(normalizado) ? Number(normalizado) : Number.NaN;
  return Number.isFinite(numero) ? Math.round(numero * 100) : null;
}

function digitosOuNulo(valor: Valor): string | null {
  const texto = typeof valor === 'number' ? numeroComoTexto(valor) : (valor ?? '');
  const digitos = texto.replace(/\D/g, '');
  return digitos === '' ? null : digitos;
}

/** Data da planilha (serial do Excel ou texto dd/mm/aaaa hh:mm:ss, hora da loja) em ISO UTC. */
function instanteDaCelula(valor: Valor): string | null {
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor < 1 || valor > 2958465) return null;
    // Arredonda ao segundo para não carregar o erro de ponto flutuante da fração do dia.
    const horaLocalMs = MS_DATA_BASE_EXCEL + Math.round(valor * 86400) * 1000;
    return new Date(horaLocalMs + DESLOCAMENTO_FUSO_MS).toISOString();
  }
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec((valor ?? '').trim());
  if (partes === null) return null;
  const [dia, mes, ano, hora, minuto, segundo] = [partes[1], partes[2], partes[3], partes[4], partes[5], partes[6]].map(
    (parte) => (parte === undefined ? 0 : Number(parte)),
  ) as [number, number, number, number, number, number];
  const horaLocalMs = Date.UTC(ano, mes - 1, dia, hora, minuto, segundo);
  const conferencia = new Date(horaLocalMs);
  if (conferencia.getUTCDate() !== dia || conferencia.getUTCMonth() !== mes - 1 || hora > 23 || minuto > 59 || segundo > 59) {
    return null;
  }
  return new Date(horaLocalMs + DESLOCAMENTO_FUSO_MS).toISOString();
}
