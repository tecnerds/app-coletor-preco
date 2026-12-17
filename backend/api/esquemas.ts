import { z } from 'zod';
import { CAMPOS_RECUSAVEIS } from '../service/servico-identificacao.js';

// Mensagens de validação do Zod em português.
z.config(z.locales.pt());

const textoOpcional = z.string().nullish();

// Formato do e-mail e tamanho mínimo da senha são checados aqui para dar erro por campo;
// o service aplica as mesmas regras de novo, porque é ele o dono da regra de negócio.
const email = z.string().trim().meta({ format: 'email' }).pipe(z.email());

export const esquemaCadastroUsuario = z.object({
  nome: z.string(),
  email,
  senha: z.string().min(8),
});

const perfil = z.enum(['admin', 'repositor']);

/** Conta criada pelo administrador. */
export const esquemaNovoUsuario = esquemaCadastroUsuario.extend({ perfil: perfil.optional() });

export const esquemaAtualizacaoUsuario = z
  .object({ perfil: perfil.optional(), ativo: z.boolean().optional() })
  .refine((campos) => campos.perfil !== undefined || campos.ativo !== undefined, 'Informe o perfil ou a situação da conta');

export const esquemaLogin = z.object({
  email: z.string(),
  senha: z.string(),
});

export const esquemaLoja = z.object({
  nome: z.string(),
  rede: textoOpcional,
  cidade: textoOpcional,
  endereco: textoOpcional,
  propria: z.boolean().optional(),
});

export const esquemaAtualizacaoLoja = z.object({
  propria: z.boolean(),
});

export const esquemaProduto = z.object({
  ean: z.string(),
  nome: z.string(),
  marca: textoOpcional,
  unidade: textoOpcional,
});

export const esquemaColeta = z.object({
  produtoId: z.number().int().positive(),
  lojaId: z.number().int().positive(),
  preco: z.string(),
  emPromocao: z.boolean().optional(),
  coletadoEm: z.string().optional(),
  /** Quem coletou já conferiu o preço fora do normal (409 preco_suspeito). */
  confirmado: z.boolean().optional(),
});

export const esquemaFiltroColetas = z.object({
  produtoId: z.coerce.number().int().positive().optional(),
  lojaId: z.coerce.number().int().positive().optional(),
  /** Só as de quem pediu. Na query tudo é texto, e z.coerce.boolean leria 'false' como true. */
  minhas: z
    .enum(['true', 'false'])
    .optional()
    .transform((valor) => valor === 'true'),
  origem: z.enum(['manual', 'importacao', 'nfce']).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  deslocamento: z.coerce.number().int().min(0).default(0),
});

export const esquemaBusca = z.object({
  busca: z.string().optional(),
});

export const esquemaParametroId = z.object({
  id: z.coerce.number().int().positive(),
});

// Quantidade chega como texto ("0,112"); número é aceito por robustez. A regra de formato é do service.
const quantidade = z.union([z.string(), z.number()]);
// Opcional que também aceita null (vira undefined).
const opcional = <T extends z.ZodType>(esquema: T) => esquema.nullish().transform((valor) => valor ?? undefined);

export const esquemaEntradaEstoque = z.object({
  produtoId: z.number().int().positive(),
  quantidade,
  custoUnitario: opcional(z.string()),
  documento: textoOpcional,
  data: opcional(z.string()),
});

export const esquemaInventario = z.object({
  produtoId: z.number().int().positive(),
  quantidadeContada: quantidade,
});

export const esquemaAjuste = z.object({
  produtoId: z.number().int().positive(),
  quantidade,
  motivo: z.string(),
});

export const esquemaFiltroSaldos = z.object({
  busca: z.string().optional(),
  situacao: z.enum(['negativo', 'zerado', 'positivo', 'nao_inventariado']).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  deslocamento: z.coerce.number().int().min(0).default(0),
});

export const esquemaFiltroExtrato = z.object({
  limite: z.coerce.number().int().min(1).max(200).default(50),
  deslocamento: z.coerce.number().int().min(0).default(0),
});

export const esquemaParametrosProduto = z.object({
  id: z.coerce.number().int().positive(),
  produtoId: z.coerce.number().int().positive(),
});

export const esquemaParametroProdutoId = esquemaParametrosProduto.pick({ produtoId: true });

/** Ajuste do administrador na lista de coleta. */
export const esquemaAjusteLista = z.object({ tipo: z.enum(['incluir', 'tirar']) });

export const esquemaArquivoImportacao = z.object({
  produtos: z.array(
    z.object({
      codigo: z.string(),
      ean: z.string().nullish().transform((valor) => valor ?? null),
      nome: z.string(),
      unidade: textoOpcional,
      ncm: textoOpcional,
    }),
  ),
  vendas: z.array(
    z.object({
      codigoProduto: z.string(),
      numeroNota: z.union([z.string(), z.number()]),
      data: z.string(),
      quantidade: z.number(),
      precoUnitario: z.string(),
      valorTotal: z.string(),
    }),
  ),
  avisos: z
    .array(z.object({ linha: z.number().optional(), codigoProduto: z.string().optional(), mensagem: z.string() }))
    .optional(),
  origem: textoOpcional,
  periodo: z.object({ inicio: z.string(), fim: z.string() }).nullish(),
  totais: z.record(z.string(), z.number()).optional(),
  geradoEm: z.string().optional(),
});

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');

/** Lote de XMLs da NFC-e; o navegador manda o JSON compactado em gzip (Content-Encoding). */
export const esquemaLoteNfce = z.object({
  arquivos: z
    .array(z.object({ nome: z.string().max(500), conteudo: z.string() }))
    .min(1)
    .max(50_000),
});

export const esquemaFiltroNfce = z.object({
  inicio: dia.optional(),
  fim: dia.optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  deslocamento: z.coerce.number().int().min(0).default(0),
});

export const esquemaParametrosNfce = z.object({
  id: z.coerce.number().int().positive(),
  chave: z.string(),
});

/** Arquivo que chega cru no corpo (express.raw). */
export const esquemaPlanilha = z
  .instanceof(Buffer, { message: 'Envie a planilha (.xls) no corpo, com Content-Type application/vnd.ms-excel' })
  .refine((planilha) => planilha.length > 0, 'A planilha está vazia');

export const esquemaParametrosCaixa = z.object({
  id: z.coerce.number().int().positive(),
  produtoId: z.coerce.number().int().positive(),
});

export const esquemaConsultaIdentificacao = z.object({
  produtoId: z.coerce.number().int().positive().optional(),
});

export const esquemaPedidoCadastro = z.object({
  produtoId: z.number().int().positive(),
  ean: z.string().trim().min(1).max(20),
});

export const esquemaConfirmacaoCadastro = esquemaPedidoCadastro.extend({
  recusados: z.array(z.enum(CAMPOS_RECUSAVEIS)).max(CAMPOS_RECUSAVEIS.length).optional(),
});
