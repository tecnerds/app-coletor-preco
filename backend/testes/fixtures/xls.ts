// Escritor mínimo de planilhas Excel 97 (OLE2 + BIFF8) só para os testes. Nada de produção usa isto.

/** Célula: texto (LABELSST), número (NUMBER), RK (número em formato compacto), LABEL ou vazia. */
export type CelulaXls =
  | string
  | number
  | { rk: number }
  /** RK em ponto flutuante (32 bits altos do double); `x100` liga a flag de divisão por 100. */
  | { rkIeee: number; x100?: boolean }
  /** MULRK: números seguidos num só registro, a partir desta coluna (as colunas seguintes do array são ignoradas). */
  | { mulrk: (number | { rkIeee: number; x100?: boolean })[] }
  /** FORMULA com resultado número, texto (seguido de STRING), booleano, erro ou vazio. */
  | { formula: number | string }
  | { formulaBooleana: boolean }
  | { formulaErro: number }
  | { formulaVazia: true }
  | { rotulo: string }
  | null;

export interface OpcoesXls {
  /** Tamanho do setor OLE2 (512 por padrão). */
  tamanhoSetor?: 512 | 4096;
  /** Bytes de dados por registro SST/CONTINUE; um valor pequeno força o uso de CONTINUE. */
  limiteRegistro?: number;
  /** Na continuação de uma string partida, troca de 8 para 16 bits (como o Excel faz às vezes). */
  alargarContinuacao?: boolean;
  /** Preenche o stream até pelo menos este tamanho, para sair do mini stream (corte de 4096). */
  tamanhoMinimoStream?: number;
  /** Nome do stream da pasta de trabalho ("Workbook" por padrão; "Book" simula BIFF5). */
  nomeStream?: string;
  /** Versão do BOF (0x0600 = BIFF8). */
  versaoBiff?: number;
}

const FIM_DE_CADEIA = 0xfffffffe;
const LIVRE = 0xffffffff;
const SETOR_FAT = 0xfffffffd;

/** Monta um .xls com uma planilha. Cada linha da matriz vira uma linha da planilha. */
export function criarXls(linhas: CelulaXls[][], opcoes: OpcoesXls = {}): Uint8Array {
  const workbook = montarWorkbook(linhas, opcoes);
  return empacotarOle2(workbook, opcoes);
}

function registro(tipo: number, dados: Uint8Array | number[]): Uint8Array {
  const saida = new Uint8Array(4 + dados.length);
  const visao = new DataView(saida.buffer);
  visao.setUint16(0, tipo, true);
  visao.setUint16(2, dados.length, true);
  saida.set(dados, 4);
  return saida;
}

function juntar(partes: Uint8Array[]): Uint8Array {
  const saida = new Uint8Array(partes.reduce((soma, parte) => soma + parte.length, 0));
  let posicao = 0;
  for (const parte of partes) {
    saida.set(parte, posicao);
    posicao += parte.length;
  }
  return saida;
}

function bytes(preencher: (visao: DataView) => void, tamanho: number): Uint8Array {
  const saida = new Uint8Array(tamanho);
  preencher(new DataView(saida.buffer));
  return saida;
}

function codificarRk(valor: number): number {
  if (Number.isInteger(valor)) return ((valor << 2) | 2) >>> 0;
  const centesimos = Math.round(valor * 100);
  if (Math.abs(valor * 100 - centesimos) > 1e-9) throw new Error('RK só aceita inteiro ou centésimos');
  return ((centesimos << 2) | 3) >>> 0;
}

function palavraRk(valor: number | { rkIeee: number; x100?: boolean }): number {
  if (typeof valor === 'object') {
    const buffer = new DataView(new ArrayBuffer(8));
    buffer.setFloat64(0, valor.rkIeee, true);
    // O RK guarda só os 32 bits altos do double: os baixos precisam ser zero.
    if (buffer.getUint32(0, true) !== 0) throw new Error('Valor sem representação exata em RK IEEE');
    return ((buffer.getUint32(4, true) & 0xfffffffc) | (valor.x100 ? 1 : 0)) >>> 0;
  }
  return codificarRk(valor);
}

function montarWorkbook(linhas: CelulaXls[][], opcoes: OpcoesXls): Uint8Array {
  const versao = opcoes.versaoBiff ?? 0x0600;
  const bof = (tipo: number) =>
    registro(
      0x0809,
      bytes((v) => {
        v.setUint16(0, versao, true);
        v.setUint16(2, tipo, true);
        v.setUint16(4, 0x0dbb, true);
        v.setUint16(6, 0x07cc, true);
      }, 16),
    );
  const eof = registro(0x000a, []);

  // Tabela de strings compartilhadas, na ordem em que aparecem.
  const textos: string[] = [];
  let totalReferencias = 0;
  const indiceDoTexto = (texto: string) => {
    totalReferencias++;
    let indice = textos.indexOf(texto);
    if (indice < 0) indice = textos.push(texto) - 1;
    return indice;
  };

  const planilha: Uint8Array[] = [bof(0x0010)];
  linhas.forEach((celulas, linha) => {
    let ocupadas = 0; // posições do array já cobertas por um MULRK anterior
    celulas.forEach((celula, posicao) => {
      if (ocupadas > 0) {
        ocupadas--;
        return;
      }
      const colunaAtual = posicao;
      if (celula === null) return;
      const cabecalho = (v: DataView, col = colunaAtual) => {
        v.setUint16(0, linha, true);
        v.setUint16(2, col, true);
        v.setUint16(4, 0x000f, true);
      };
      if (typeof celula === 'string') {
        const indice = indiceDoTexto(celula);
        planilha.push(registro(0x00fd, bytes((v) => (cabecalho(v), v.setUint32(6, indice, true)), 10)));
      } else if (typeof celula === 'number') {
        planilha.push(registro(0x0203, bytes((v) => (cabecalho(v), v.setFloat64(6, celula, true)), 14)));
      } else if ('rk' in celula || 'rkIeee' in celula) {
        const rk = palavraRk('rk' in celula ? celula.rk : celula);
        planilha.push(registro(0x027e, bytes((v) => (cabecalho(v), v.setUint32(6, rk, true)), 10)));
      } else if ('mulrk' in celula) {
        const valores = celula.mulrk;
        planilha.push(
          registro(
            0x00bd,
            bytes((v) => {
              v.setUint16(0, linha, true);
              v.setUint16(2, colunaAtual, true);
              valores.forEach((valor, i) => {
                v.setUint16(4 + i * 6, 0x000f, true);
                v.setUint32(6 + i * 6, palavraRk(valor), true);
              });
              v.setUint16(4 + valores.length * 6, colunaAtual + valores.length - 1, true);
            }, 6 + valores.length * 6),
          ),
        );
        ocupadas = valores.length - 1;
      } else if ('rotulo' in celula) {
        const texto = Uint8Array.from([...celula.rotulo], (c) => c.charCodeAt(0)); // Latin-1
        const dados = new Uint8Array(8 + 1 + texto.length);
        const v = new DataView(dados.buffer);
        cabecalho(v);
        v.setUint16(6, texto.length, true);
        dados[8] = 0; // 8 bits (Latin-1)
        dados.set(texto, 9);
        planilha.push(registro(0x0204, dados));
      } else {
        // FORMULA: linha, coluna, xf, resultado (8 bytes), opções (2), cache (4), tamanho da fórmula (2).
        const dados = new Uint8Array(22);
        const v = new DataView(dados.buffer);
        cabecalho(v);
        let texto: string | null = null;
        if ('formula' in celula && typeof celula.formula === 'number') {
          v.setFloat64(6, celula.formula, true);
        } else {
          // Resultado não numérico: 8 bytes com 0xFFFF no fim e o tipo no primeiro byte.
          dados[12] = 0xff;
          dados[13] = 0xff;
          if ('formula' in celula) {
            dados[6] = 0;
            texto = celula.formula as string;
          } else if ('formulaBooleana' in celula) {
            dados[6] = 1;
            dados[8] = celula.formulaBooleana ? 1 : 0;
          } else if ('formulaErro' in celula) {
            dados[6] = 2;
            dados[8] = celula.formulaErro;
          } else {
            dados[6] = 3;
          }
        }
        planilha.push(registro(0x0006, dados));
        if (texto !== null) {
          const codigos = [...texto].map((c) => c.charCodeAt(0));
          const largo = codigos.some((c) => c > 0xff);
          const corpo = new Uint8Array(3 + codigos.length * (largo ? 2 : 1));
          const sv = new DataView(corpo.buffer);
          sv.setUint16(0, codigos.length, true);
          corpo[2] = largo ? 1 : 0;
          codigos.forEach((c, i) => (largo ? sv.setUint16(3 + i * 2, c, true) : (corpo[3 + i] = c)));
          planilha.push(registro(0x0207, corpo));
        }
      }
    });
  });
  planilha.push(eof);
  const bytesPlanilha = juntar(planilha);

  const sst = registrosSst(textos, totalReferencias, opcoes);
  const nomePlanilha = 'Plan1';
  const boundsheetTamanho = 4 + 8 + nomePlanilha.length;
  const globaisSemBoundsheet = juntar([bof(0x0005), ...sst, eof]);
  const deslocamentoPlanilha = globaisSemBoundsheet.length + boundsheetTamanho;

  const boundsheet = registro(
    0x0085,
    bytes((v) => {
      v.setUint32(0, deslocamentoPlanilha, true);
      v.setUint8(4, 0);
      v.setUint8(5, 0);
      v.setUint8(6, nomePlanilha.length);
      v.setUint8(7, 0);
      for (let i = 0; i < nomePlanilha.length; i++) v.setUint8(8 + i, nomePlanilha.charCodeAt(i));
    }, 8 + nomePlanilha.length),
  );

  return juntar([bof(0x0005), boundsheet, ...sst, eof, bytesPlanilha]);
}

/** SST (0x00FC) seguido de quantos CONTINUE (0x003C) forem precisos para respeitar o limite. */
function registrosSst(textos: string[], total: number, opcoes: OpcoesXls): Uint8Array[] {
  const limite = opcoes.limiteRegistro ?? 8224;
  const registros: number[][] = [[]];
  const atual = () => registros[registros.length - 1]!;
  const novo = () => registros.push([]);
  const u32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

  atual().push(...u32(total), ...u32(textos.length));

  for (const texto of textos) {
    const largo = /[^\x00-\xff]/.test(texto);
    // Cabeçalho (3 bytes) mais pelo menos um caractere não podem ser separados.
    if (limite - atual().length < 3 + (largo ? 2 : 1)) novo();
    atual().push(texto.length & 0xff, texto.length >>> 8, largo ? 1 : 0);

    let restantes = [...texto];
    let ehLargo = largo;
    while (restantes.length > 0) {
      const porCaractere = ehLargo ? 2 : 1;
      const cabem = Math.floor((limite - atual().length) / porCaractere);
      const pedaco = restantes.slice(0, cabem);
      for (const caractere of pedaco) {
        const codigo = caractere.charCodeAt(0);
        atual().push(codigo & 0xff);
        if (ehLargo) atual().push(codigo >>> 8);
      }
      restantes = restantes.slice(pedaco.length);
      if (restantes.length > 0) {
        novo();
        // A continuação recomeça com o byte de opções, que pode mudar a largura.
        if (!ehLargo && opcoes.alargarContinuacao) ehLargo = true;
        atual().push(ehLargo ? 1 : 0);
      }
    }
  }

  return registros.map((dados, posicao) => registro(posicao === 0 ? 0x00fc : 0x003c, dados));
}

// --- OLE2 -----------------------------------------------------------------------------------

function empacotarOle2(workbook: Uint8Array, opcoes: OpcoesXls): Uint8Array {
  const tamanhoSetor = opcoes.tamanhoSetor ?? 512;
  const entradasPorSetor = tamanhoSetor / 4;
  const corte = 4096;

  let dados = workbook;
  if (opcoes.tamanhoMinimoStream !== undefined && dados.length < opcoes.tamanhoMinimoStream) {
    // Preenche com zeros depois do EOF final (o leitor para no EOF da planilha).
    const maior = new Uint8Array(opcoes.tamanhoMinimoStream);
    maior.set(dados);
    dados = maior;
  }
  const noMiniStream = dados.length < corte;

  const setoresDe = (tamanho: number) => Math.max(1, Math.ceil(tamanho / tamanhoSetor));

  // Ordem dos setores: dados (ou mini stream), mini FAT, diretório, FAT.
  const miniSetores = Math.ceil(dados.length / 64);
  const setoresDados = noMiniStream ? setoresDe(miniSetores * 64) : setoresDe(dados.length);
  const setoresMiniFat = noMiniStream ? setoresDe(miniSetores * 4) : 0;
  const entradasDiretorio = tamanhoSetor / 128;
  const setoresDiretorio = 1;
  const semFat = setoresDados + setoresMiniFat + setoresDiretorio;
  let setoresFat = 1;
  while (setoresFat * entradasPorSetor < semFat + setoresFat) setoresFat++;
  if (setoresFat > 109) throw new Error('Fixture não suporta DIFAT');

  const inicioDados = 0;
  const inicioMiniFat = inicioDados + setoresDados;
  const inicioDiretorio = inicioMiniFat + setoresMiniFat;
  const inicioFat = inicioDiretorio + setoresDiretorio;
  const totalSetores = inicioFat + setoresFat;

  // FAT
  const fat = new Array<number>(setoresFat * entradasPorSetor).fill(LIVRE);
  const encadear = (inicio: number, quantidade: number) => {
    for (let i = 0; i < quantidade; i++) fat[inicio + i] = i === quantidade - 1 ? FIM_DE_CADEIA : inicio + i + 1;
  };
  encadear(inicioDados, setoresDados);
  if (setoresMiniFat > 0) encadear(inicioMiniFat, setoresMiniFat);
  encadear(inicioDiretorio, setoresDiretorio);
  for (let i = 0; i < setoresFat; i++) fat[inicioFat + i] = SETOR_FAT;

  // Mini FAT
  const miniFat = new Array<number>(Math.max(1, setoresMiniFat) * entradasPorSetor).fill(LIVRE);
  if (noMiniStream) {
    for (let i = 0; i < miniSetores; i++) miniFat[i] = i === miniSetores - 1 ? FIM_DE_CADEIA : i + 1;
  }

  // Diretório
  const diretorio = new Uint8Array(setoresDiretorio * tamanhoSetor);
  const dv = new DataView(diretorio.buffer);
  const escreverEntrada = (indice: number, nome: string, tipo: number, filho: number, inicio: number, tamanho: number) => {
    const base = indice * 128;
    if (nome.length > 0) {
      for (let i = 0; i < nome.length; i++) dv.setUint16(base + i * 2, nome.charCodeAt(i), true);
      dv.setUint16(base + 64, (nome.length + 1) * 2, true);
    }
    dv.setUint8(base + 66, tipo);
    dv.setUint8(base + 67, 1);
    dv.setUint32(base + 68, LIVRE, true); // irmão esquerdo
    dv.setUint32(base + 72, LIVRE, true); // irmão direito
    dv.setUint32(base + 76, filho, true);
    dv.setUint32(base + 116, inicio, true);
    dv.setUint32(base + 120, tamanho, true);
  };
  escreverEntrada(0, 'Root Entry', 5, 1, noMiniStream ? inicioDados : FIM_DE_CADEIA, noMiniStream ? miniSetores * 64 : 0);
  escreverEntrada(1, opcoes.nomeStream ?? 'Workbook', 2, LIVRE, noMiniStream ? 0 : inicioDados, dados.length);
  for (let i = 2; i < entradasDiretorio; i++) escreverEntrada(i, '', 0, LIVRE, 0, 0);

  // Cabeçalho (512 bytes, dentro do primeiro setor do arquivo)
  const cabecalho = new Uint8Array(tamanhoSetor);
  const hv = new DataView(cabecalho.buffer);
  cabecalho.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  hv.setUint16(24, 0x003e, true);
  hv.setUint16(26, tamanhoSetor === 4096 ? 4 : 3, true);
  hv.setUint16(28, 0xfffe, true);
  hv.setUint16(30, tamanhoSetor === 4096 ? 12 : 9, true);
  hv.setUint16(32, 6, true);
  hv.setUint32(40, tamanhoSetor === 4096 ? 1 : 0, true);
  hv.setUint32(44, setoresFat, true);
  hv.setUint32(48, inicioDiretorio, true);
  hv.setUint32(56, corte, true);
  hv.setUint32(60, setoresMiniFat > 0 ? inicioMiniFat : FIM_DE_CADEIA, true);
  hv.setUint32(64, setoresMiniFat, true);
  hv.setUint32(68, FIM_DE_CADEIA, true);
  hv.setUint32(72, 0, true);
  for (let i = 0; i < 109; i++) hv.setUint32(76 + i * 4, i < setoresFat ? inicioFat + i : LIVRE, true);

  const arquivo = new Uint8Array(tamanhoSetor * (totalSetores + 1));
  arquivo.set(cabecalho, 0);
  const colocar = (setor: number, conteudo: Uint8Array) => arquivo.set(conteudo, (setor + 1) * tamanhoSetor);
  colocar(inicioDados, dados);
  if (setoresMiniFat > 0) colocar(inicioMiniFat, uint32Bytes(miniFat));
  colocar(inicioDiretorio, diretorio);
  colocar(inicioFat, uint32Bytes(fat));
  return arquivo;
}

function uint32Bytes(valores: number[]): Uint8Array {
  const saida = new Uint8Array(valores.length * 4);
  const v = new DataView(saida.buffer);
  valores.forEach((valor, i) => v.setUint32(i * 4, valor, true));
  return saida;
}
