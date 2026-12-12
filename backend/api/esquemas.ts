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
});

export const esquemaFiltroColetas = z.object({
  produtoId: z.coerce.number().int().positive().optional(),
  lojaId: z.coerce.number().int().positive().optional(),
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
  situacao: z.enum(['negativo', 'zerado', 'positivo']).optional(),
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
