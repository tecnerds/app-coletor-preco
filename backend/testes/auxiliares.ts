import type { Express } from 'express';
import request from 'supertest';
import { abrirBanco, type Banco } from '../infraestrutura/banco.js';
import { criarApp, criarServicos, type Servicos } from '../index.js';
import { ErroIndisponivel } from '../service/erros.js';
import type {
  CompositorEcommercePorta,
  ContextoLeitura,
  LeitorEmbalagemPorta,
  RecortadorFundoPorta,
} from '../service/portas/identificacao.js';
import type {
  ArmazenamentoImagensPorta,
  ArquivoImagem,
  CatalogoImagensPorta,
  ResultadoCatalogo,
} from '../service/portas/imagens.js';
import type { LeituraEmbalagem, Ponto } from '../service/tipos.js';

/** Bytes mínimos que passam pela checagem de tipo (assinatura do JPEG e do PNG). */
export const JPEG_DE_TESTE = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
export const PNG_DE_TESTE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

/** Catálogo externo falso: responde o que o teste configurar e anota os EANs consultados. */
export class CatalogoImagensFalso implements CatalogoImagensPorta {
  readonly consultas: string[] = [];
  readonly respostas = new Map<string, ResultadoCatalogo>();

  async buscarImagem(ean: string): Promise<ResultadoCatalogo> {
    this.consultas.push(ean);
    return this.respostas.get(ean) ?? { situacao: 'nao_encontrada' };
  }
}

export class ArmazenamentoImagensMemoria implements ArmazenamentoImagensPorta {
  readonly arquivos = new Map<string, Uint8Array>();

  gravar(nome: string, conteudo: Uint8Array): void {
    this.arquivos.set(nome, conteudo);
  }

  ler(nome: string): Uint8Array | undefined {
    return this.arquivos.get(nome);
  }
}

/** Leitura da IA com os campos vazios, sobrescritos pelo que o teste informar. */
export function leitura(parcial: Partial<LeituraEmbalagem> = {}): LeituraEmbalagem {
  return {
    ehProduto: true,
    nome: null,
    marca: null,
    tamanho: null,
    codigoBarrasImpresso: null,
    codigoEtiqueta: null,
    categoria: null,
    subcategoria: null,
    termosBusca: [],
    confianca: 'alta',
    mesmoProduto: null,
    contorno: null,
    ...parcial,
  };
}

/** IA falsa: devolve a leitura configurada (ou falha como indisponível) e anota cada chamada. */
export class LeitorEmbalagemFalso implements LeitorEmbalagemPorta {
  readonly chamadas: { foto: ArquivoImagem; contexto: ContextoLeitura }[] = [];
  resposta: LeituraEmbalagem | 'indisponivel' = leitura();

  async ler(foto: ArquivoImagem, contexto: ContextoLeitura): Promise<LeituraEmbalagem> {
    this.chamadas.push({ foto, contexto });
    if (this.resposta === 'indisponivel') throw new ErroIndisponivel('IA fora do ar');
    return this.resposta;
  }
}

/** Compositor falso: anota cada foto com contorno e cada recorte recebidos e devolve um JPEG fixo. */
export class CompositorEcommerceFalso implements CompositorEcommercePorta {
  readonly chamadas: { foto: ArquivoImagem; contorno: Ponto[] | null }[] = [];
  readonly recortes: Uint8Array[] = [];
  /** Erro ao montar a partir do recorte (ex.: recorte todo transparente). */
  falhaRecorte: Error | null = null;

  async compor(foto: ArquivoImagem, contorno: Ponto[] | null): Promise<Uint8Array> {
    this.chamadas.push({ foto, contorno });
    return JPEG_DE_TESTE;
  }

  async comporRecorte(png: Uint8Array): Promise<Uint8Array> {
    this.recortes.push(png);
    if (this.falhaRecorte) throw this.falhaRecorte;
    return JPEG_DE_TESTE;
  }
}

/** Photoroom falso: devolve um PNG fixo (ou falha com o erro configurado) e anota cada foto enviada. */
export class RecortadorFundoFalso implements RecortadorFundoPorta {
  readonly chamadas: ArquivoImagem[] = [];
  resposta: Uint8Array | Error = PNG_DE_TESTE;

  async recortar(foto: ArquivoImagem): Promise<Uint8Array> {
    this.chamadas.push(foto);
    if (this.resposta instanceof Error) throw this.resposta;
    return this.resposta;
  }
}

export interface OpcoesContextoDeTeste {
  agora?: () => Date;
  limiteDiarioImagens?: number;
  limiteDiarioIa?: number;
  /** Recorte de fundo (Photoroom); sem ele, como sem PHOTOROOM_API_KEY, a foto sai pelo contorno da IA. */
  recortador?: RecortadorFundoPorta | null;
}

/** Monta app, banco e serviços reais sobre um banco SQLite em memória, sem acesso à internet nem ao disco. */
export function criarContextoDeTeste(opcoes: OpcoesContextoDeTeste = {}): {
  app: Express;
  banco: Banco;
  servicos: Servicos;
  catalogoImagens: CatalogoImagensFalso;
  armazenamentoImagens: ArmazenamentoImagensMemoria;
  leitor: LeitorEmbalagemFalso;
  compositor: CompositorEcommerceFalso;
  fotosIdentificacao: ArmazenamentoImagensMemoria;
} {
  const banco = abrirBanco(':memory:');
  const catalogoImagens = new CatalogoImagensFalso();
  const armazenamentoImagens = new ArmazenamentoImagensMemoria();
  const leitor = new LeitorEmbalagemFalso();
  const compositor = new CompositorEcommerceFalso();
  const fotosIdentificacao = new ArmazenamentoImagensMemoria();
  const servicos = criarServicos(
    banco,
    { segredoJwt: 'segredo-de-teste', expiracaoToken: '1h' },
    {
      catalogo: catalogoImagens,
      armazenamento: armazenamentoImagens,
      limiteDiario: opcoes.limiteDiarioImagens ?? 30,
      agora: opcoes.agora,
    },
    {
      leitor,
      compositor,
      recortador: opcoes.recortador ?? null,
      fotos: fotosIdentificacao,
      limiteDiarioIa: opcoes.limiteDiarioIa ?? 300,
    },
  );
  return {
    app: criarApp(servicos),
    banco,
    servicos,
    catalogoImagens,
    armazenamentoImagens,
    leitor,
    compositor,
    fotosIdentificacao,
  };
}

/** Cadastra um usuário, faz login e devolve o token de acesso. */
export async function cadastrarEEntrar(
  app: Express,
  dados: { nome: string; email: string; senha: string } = {
    nome: 'Coletor Teste',
    email: 'coletor@exemplo.com',
    senha: 'senha-segura-123',
  },
): Promise<string> {
  await request(app).post('/auth/cadastro').send(dados);
  const resposta = await request(app).post('/auth/login').send({ email: dados.email, senha: dados.senha });
  return resposta.body.tokenAcesso as string;
}

/** O admin (primeira conta) cria um repositor, que entra; devolve o id e o token dele. */
export async function criarRepositor(
  app: Express,
  tokenAdmin: string,
  dados: { nome: string; email: string; senha: string } = {
    nome: 'Beto',
    email: 'beto@exemplo.com',
    senha: 'senha-segura-456',
  },
): Promise<{ id: number; token: string }> {
  const criado = await request(app).post('/usuarios').set({ Authorization: `Bearer ${tokenAdmin}` }).send(dados);
  const resposta = await request(app).post('/auth/login').send({ email: dados.email, senha: dados.senha });
  return { id: criado.body.id as number, token: resposta.body.tokenAcesso as string };
}
