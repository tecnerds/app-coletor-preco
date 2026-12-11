import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { ErroIndisponivel } from '../service/erros.js';
import type { ContextoLeitura, LeitorEmbalagemPorta } from '../service/portas/identificacao.js';
import type { ArquivoImagem } from '../service/portas/imagens.js';
import type { LeituraEmbalagem, ParCategoria } from '../service/tipos.js';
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
}) satisfies z.ZodType<LeituraEmbalagem>;

const FORMATO_LEITURA = betaZodOutputFormat(esquemaLeitura);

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
    const pedido = contexto.produtoEsperado
      ? `Produto esperado (escolhido pelo repositor): ${contexto.produtoEsperado}. Leia a foto.`
      : 'Não há produto esperado. Leia a foto.';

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
                source: { type: 'base64', media_type: foto.tipo, data: Buffer.from(foto.conteudo).toString('base64') },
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
    return leitura.data;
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

Lista de categorias do ERP (CATEGORIA > SUBCATEGORIA):
${lista}`;
}
