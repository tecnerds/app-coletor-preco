import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import sharp from 'sharp';
import { z } from 'zod';
import { prepararContorno } from '../service/contorno.js';
import { ErroIndisponivel, ErroValidacao } from '../service/erros.js';
import type { ContextoLeitura, LeitorEmbalagemPorta } from '../service/portas/identificacao.js';
import type { ArquivoImagem } from '../service/portas/imagens.js';
import type { LeituraEmbalagem, ParCategoria, Ponto } from '../service/tipos.js';
import { descreverErro, registrarLog } from './log.js';

export type ParametrosLeitura = Parameters<Anthropic['beta']['messages']['parse']>[0];
export interface RespostaLeitura {
  stop_reason: string | null;
  parsed_output: unknown;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
  };
}
/** A chamada à API; nos testes entra um cliente falso. */
export type AnalisarMensagem = (parametros: ParametrosLeitura) => Promise<RespostaLeitura>;

const esquemaLeitura = z.object({
  ehProduto: z.boolean().describe('false se a foto não mostra a embalagem de um produto, ou se está ilegível'),
  nome: z.string().nullable().describe('nome do produto no padrão do ERP'),
  marca: z.string().nullable().describe('marca no padrão do ERP'),
  tamanho: z.string().nullable().describe('peso ou volume impresso, ex.: 500G, 2L'),
  codigoBarrasImpresso: z
    .string()
    .nullable()
    .describe('dígitos impressos sob o código de barras, só se todos estiverem legíveis'),
  codigoEtiqueta: z.string().nullable().describe('código interno da loja na etiqueta de gôndola, só os dígitos'),
  categoria: z.string().nullable().describe('CATEGORIA de um par da lista do ERP'),
  subcategoria: z.string().nullable().describe('SUBCATEGORIA do mesmo par da lista do ERP'),
  termosBusca: z.array(z.string()).describe('de 1 a 5 buscas curtas, da mais específica à mais geral'),
  confianca: z.enum(['alta', 'media', 'baixa']),
  mesmoProduto: z.boolean().nullable().describe('se a foto é do produto esperado; null sem produto esperado'),
  contorno: z
    .array(z.object({ x: z.number(), y: z.number() }))
    .nullable()
    .describe('contorno da frente da embalagem, em pixels absolutos desta imagem; null se não for produto'),
}) satisfies z.ZodType<LeituraEmbalagem>;

const FORMATO_LEITURA = betaZodOutputFormat(esquemaLeitura);

interface LimitesImagem {
  ladoMaximo: number;
  tokensMaximos: number;
}
/** Claude 4.7 em diante (como o Opus 5.5): imagens de até 2576 px e 4784 tokens visuais vão sem redimensionar. */
const ALTA_RESOLUCAO: LimitesImagem = { ladoMaximo: 2576, tokensMaximos: 4784 };
const RESOLUCAO_PADRAO: LimitesImagem = { ladoMaximo: 1568, tokensMaximos: 1568 };

/** Python arredonda .5 para o par mais próximo, e a API segue o Python. */
function arredondarComoPython(valor: number): number {
  const piso = Math.floor(valor);
  const resto = valor - piso;
  if (resto !== 0.5) return Math.round(valor);
  return piso % 2 === 0 ? piso : piso + 1;
}

/**
 * Tamanho em que a API processa a imagem (regra da documentação "vision coordinates"): o maior tamanho na
 * mesma proporção que cabe no lado máximo e nos tokens visuais (um token a cada 28x28 px).
 */
export function tamanhoParaIa(
  largura: number,
  altura: number,
  ladoMaximo = ALTA_RESOLUCAO.ladoMaximo,
  tokensMaximos = ALTA_RESOLUCAO.tokensMaximos,
): { largura: number; altura: number } {
  const cabe = (l: number, a: number) =>
    Math.ceil(l / 28) * 28 <= ladoMaximo &&
    Math.ceil(a / 28) * 28 <= ladoMaximo &&
    Math.ceil(l / 28) * Math.ceil(a / 28) <= tokensMaximos;
  if (cabe(largura, altura)) return { largura, altura };
  if (altura > largura) {
    const deitado = tamanhoParaIa(altura, largura, ladoMaximo, tokensMaximos);
    return { largura: deitado.altura, altura: deitado.largura };
  }
  const proporcao = largura / altura;
  let menor = 1;
  let maior = largura;
  while (menor + 1 < maior) {
    const meio = Math.floor((menor + maior) / 2);
    if (cabe(meio, Math.max(arredondarComoPython(meio / proporcao), 1))) menor = meio;
    else maior = meio;
  }
  return { largura: menor, altura: Math.max(arredondarComoPython(menor / proporcao), 1) };
}

/** Alta resolução a partir do Claude 4.7; modelo que não dá para reconhecer fica com o limite menor, que é seguro. */
function limitesDoModelo(modelo: string): LimitesImagem {
  const versao = /^claude-[a-z]+-(\d+)(?:-(\d+))?/.exec(modelo);
  if (!versao) return RESOLUCAO_PADRAO;
  const principal = Number(versao[1]);
  const secundaria = Number(versao[2] ?? 0);
  return principal > 4 || (principal === 4 && secundaria >= 7) ? ALTA_RESOLUCAO : RESOLUCAO_PADRAO;
}

interface FotoParaIa {
  jpeg: Buffer;
  largura: number;
  altura: number;
  /** Tamanho da foto endireitada, antes de reduzir: o contorno volta para ele. */
  larguraOriginal: number;
  alturaOriginal: number;
}

/**
 * Endireita a foto (EXIF) e, se passar dos limites do modelo, reduz antes de mandar: assim a API não
 * redimensiona por conta própria e o contorno que a IA devolve está em pixels conhecidos.
 */
async function prepararFoto(conteudo: Uint8Array, limites: LimitesImagem): Promise<FotoParaIa> {
  try {
    const { width, height, orientation } = await sharp(conteudo).metadata();
    // Orientações 5 a 8 giram 90°: largura e altura trocam.
    const deitada = (orientation ?? 1) >= 5;
    const larguraOriginal = deitada ? height : width;
    const alturaOriginal = deitada ? width : height;
    const { largura, altura } = tamanhoParaIa(larguraOriginal, alturaOriginal, limites.ladoMaximo, limites.tokensMaximos);
    let imagem = sharp(conteudo).rotate();
    if (largura !== larguraOriginal || altura !== alturaOriginal) imagem = imagem.resize(largura, altura, { fit: 'fill' });
    const jpeg = await imagem.jpeg({ quality: 90 }).toBuffer();
    return { jpeg, largura, altura, larguraOriginal, alturaOriginal };
  } catch {
    throw new ErroValidacao('Não foi possível ler a foto. Fotografe de novo.');
  }
}

/** Contorno nos pixels da foto mandada → pixels da foto endireitada (antes de reduzir). */
function contornoNaFoto(contorno: readonly Ponto[] | null, foto: FotoParaIa): Ponto[] | null {
  if (!contorno) return null;
  const escalaX = foto.larguraOriginal / foto.largura;
  const escalaY = foto.alturaOriginal / foto.altura;
  const pontos = contorno.map((ponto) => ({ x: Math.round(ponto.x * escalaX), y: Math.round(ponto.y * escalaY) }));
  return prepararContorno(pontos, foto.larguraOriginal, foto.alturaOriginal);
}

/**
 * Lê a foto da frente da embalagem com o Claude (visão + saída estruturada). O prompt de sistema
 * tem o padrão do cadastro do ERP e as listas de categoria; ele não muda entre as fotos e fica em
 * cache. Qualquer falha da API vira ErroIndisponivel: o app segue pelo código de barras e pelo nome.
 */
export class LeitorEmbalagemClaude implements LeitorEmbalagemPorta {
  private cliente: Anthropic | undefined;

  constructor(
    private readonly modelo: string,
    private readonly analisar: AnalisarMensagem = (parametros) => {
      // new Anthropic() lê ANTHROPIC_API_KEY ou o login do `ant auth login`.
      this.cliente ??= new Anthropic({ timeout: 60_000, maxRetries: 1 });
      return this.cliente.beta.messages.parse(parametros);
    },
  ) {}

  async ler(foto: ArquivoImagem, contexto: ContextoLeitura): Promise<LeituraEmbalagem> {
    const enviada = await prepararFoto(foto.conteudo, limitesDoModelo(this.modelo));
    const esperado = contexto.produtoEsperado
      ? `Produto esperado (escolhido pelo repositor): ${contexto.produtoEsperado}.`
      : 'Não há produto esperado.';
    const pedido = `${esperado} A imagem tem ${enviada.largura}x${enviada.altura} pixels. Leia a foto.`;

    let resposta: RespostaLeitura;
    try {
      resposta = await this.analisar({
        model: this.modelo,
        max_tokens: 16_000,
        // Recusa do modelo é repetida no modelo de reserva, dentro da mesma chamada.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: FORMATO_LEITURA },
        system: [{ type: 'text', text: promptDeSistema(contexto.categorias), cache_control: { type: 'ephemeral' } }],
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/jpeg', data: enviada.jpeg.toString('base64') },
              },
              { type: 'text', text: pedido },
            ],
          },
        ],
      });
    } catch (erro) {
      if (!(erro instanceof Anthropic.AnthropicError)) throw erro;
      registrarLog('warn', 'ia.indisponivel', descreverErro(erro));
      throw new ErroIndisponivel('IA indisponível');
    }

    registrarLog('info', 'ia.leitura', {
      modelo: this.modelo,
      stopReason: resposta.stop_reason,
      inputTokens: resposta.usage?.input_tokens,
      cacheReadTokens: resposta.usage?.cache_read_input_tokens,
      cacheWriteTokens: resposta.usage?.cache_creation_input_tokens,
      outputTokens: resposta.usage?.output_tokens,
    });
    const leitura = esquemaLeitura.safeParse(resposta.parsed_output);
    if (resposta.stop_reason === 'refusal' || !leitura.success) {
      throw new ErroIndisponivel('A IA não conseguiu ler esta foto');
    }
    return { ...leitura.data, contorno: contornoNaFoto(leitura.data.contorno, enviada) };
  }
}

/** Texto fixo para as mesmas listas: qualquer mudança aqui invalida o cache do prompt. */
function promptDeSistema(categorias: readonly ParCategoria[]): string {
  const lista = categorias.map((par) => `${par.categoria} > ${par.subcategoria}`).join('\n');
  return `Você lê fotos tiradas com o celular por repositores de um supermercado brasileiro. A foto deve mostrar a frente da embalagem de um produto, às vezes com a etiqueta de preço da gôndola. Sua leitura serve para achar o produto no cadastro do ERP da loja e para completar campos vazios desse cadastro.

Padrão do cadastro do ERP:
- Texto em MAIÚSCULAS, sem acentos nem cedilha, com no máximo 60 caracteres.
- Nomes abreviados: tipo do produto, marca, variante e tamanho. Exemplos reais: "AMAC. CONC. COMFORT 500ML PURO CUIDADO", "MILHO VERDE 170G FUGINI SACHET", "BEBIDA LACTEA TODDYNHO 200ML", "PRESUNTO SADIA S/CAPA GORD. KG".
- Tamanho com a unidade colada ao número: 500G, 1KG, 2L, 350ML, 12UN.

Como preencher:
- ehProduto: false se a foto não mostra a embalagem de um produto ou se não dá para ler.
- nome: o nome do produto no padrão do ERP.
- marca: a marca como aparece na embalagem, no padrão do ERP (ex.: "COCA-COLA", "PILAO").
- tamanho: o peso ou volume impresso na embalagem.
- codigoBarrasImpresso: os dígitos impressos sob o código de barras, somente se todos estiverem nítidos na foto; caso contrário, null. Não complete dígitos que não aparecem: o código é conferido depois com o leitor de código de barras.
- codigoEtiqueta: o código interno da loja impresso na etiqueta de gôndola, só os dígitos; null se não houver etiqueta legível.
- categoria e subcategoria: um par copiado exatamente da lista abaixo; null se nenhum par servir.
- termosBusca: de 1 a 5 buscas curtas (1 a 3 palavras cada) para achar o produto pelo nome no cadastro, da mais específica à mais geral, com as palavras e abreviações que o ERP usaria. Ex.: ["COCA COLA ZERO 2L", "COCA COLA ZERO", "COCA COLA"].
- confianca: alta, media ou baixa, conforme a nitidez da foto e a sua certeza.
- mesmoProduto: quando a mensagem informar um produto esperado, true se a foto é desse produto (mesma marca, variante e tamanho) e false se não é; null quando não houver produto esperado.
- contorno: o contorno da frente da embalagem do produto principal, usado para recortar a foto para o e-commerce. É um polígono de 8 a 40 pontos em volta do produto, em sentido horário, em pixels absolutos da imagem recebida (origem no canto de cima, à esquerda; x cresce para a direita e y para baixo; o tamanho da imagem vem na mensagem). Coloque os pontos sobre a borda externa da embalagem, incluindo tampa, abas, soldas, partes transparentes e laterais visíveis; ponha um ponto em cada canto e mais pontos onde a borda faz curva. O que ficar fora do contorno é apagado: na dúvida, coloque o ponto um pouco para fora da embalagem, nunca para dentro. Não inclua a etiqueta da gôndola, mãos nem a prateleira. null se ehProduto for false.

Lista de categorias do ERP (CATEGORIA > SUBCATEGORIA):
${lista}`;
}
