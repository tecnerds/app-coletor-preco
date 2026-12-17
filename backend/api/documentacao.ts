import { z } from 'zod';
import { esquemaCadastroUsuario, esquemaLoteNfce, esquemaLogin } from './esquemas.js';

const esquemaRespostaToken = z.object({
  tokenAcesso: z.string(),
});

const esquemaRespostaUsuario = z.object({
  id: z.number().int(),
  nome: z.string(),
  email: z.string(),
  perfil: z.enum(['admin', 'repositor']),
  ativo: z.boolean(),
  criadoEm: z.string(),
});

const esquemaRespostaErro = z.object({
  erro: z.string(),
});

const esquemaRespostaValidacao = z.object({
  erro: z.string(),
  detalhes: z.array(z.object({ campo: z.string(), mensagem: z.string() })).optional(),
});

// Dinheiro e quantidade saem como texto decimal ('14.95', '2.000').
const dinheiro = z.string().describe('Valor em reais, texto decimal com 2 casas, como "14.95".');
const quantidade = z.string().describe('Quantidade, texto decimal com 3 casas, como "2.000".');
const instante = z.string().describe('Data e hora em ISO 8601 (UTC).');
const dia = z.string().describe('Dia no formato AAAA-MM-DD, no fuso da loja.');

const esquemaRespostaPreviaNfce = z.object({
  cnpjEmitente: z.string().nullable(),
  cnpjNovoNaLoja: z.boolean(),
  notas: z.object({
    novas: z.number().int(),
    canceladas: z.number().int(),
    jaImportadas: z.number().int(),
    cancelamentosDeImportadas: z.number().int(),
  }),
  periodo: z.object({ inicio: dia, fim: dia }).nullable(),
  valorTotal: dinheiro,
  itens: z.number().int(),
  produtos: z.object({ existentes: z.number().int(), novos: z.number().int() }),
  eansRecuperados: z.array(
    z.object({ produtoId: z.number().int(), codigo: z.string(), nome: z.string(), ean: z.string() }),
  ),
  ncmsPreenchidos: z.number().int(),
  divergencias: z.array(
    z.object({
      produtoId: z.number().int(),
      codigo: z.string(),
      nome: z.string(),
      ean: z.string(),
      motivo: z.string(),
    }),
  ),
  numerosFaltando: z.array(z.object({ serie: z.number().int(), de: z.number().int(), ate: z.number().int() })),
  ignorados: z.array(z.object({ arquivo: z.string(), motivo: z.string() })),
  avisos: z.array(z.object({ arquivo: z.string(), mensagem: z.string() })),
});

const esquemaResultadoImportacaoNfce = z.object({
  importacaoId: z.number().int().nullable(),
  notas: z.number().int(),
  canceladas: z.number().int(),
  cancelamentos: z.number().int(),
  produtosCriados: z.number().int(),
  movimentos: z.number().int(),
  coletas: z.number().int(),
  eansRecuperados: z.number().int(),
  ncmsPreenchidos: z.number().int(),
});

const situacaoNfce = z.enum(['autorizada', 'cancelada']);

const esquemaRespostaResumoNfce = z.object({
  chave: z.string(),
  numero: z.number().int(),
  serie: z.number().int(),
  emitidaEm: instante,
  tipoEmissao: z.number().int(),
  situacao: situacaoNfce,
  valorTotal: dinheiro,
  itens: z.number().int().describe('Quantidade de itens da nota.'),
  consumidorIdentificado: z.boolean(),
});

const esquemaRespostaNfce = z.object({
  chave: z.string(),
  numero: z.number().int(),
  serie: z.number().int(),
  emitidaEm: instante,
  tipoEmissao: z.number().int(),
  situacao: situacaoNfce,
  protocolo: z.string(),
  autorizadaEm: instante.nullable(),
  canceladaEm: instante.nullable(),
  valorProdutos: dinheiro,
  desconto: dinheiro,
  valorTotal: dinheiro,
  tributos: dinheiro.nullable(),
  troco: dinheiro,
  consumidorIdentificado: z.boolean(),
  itens: z.array(
    z.object({
      numero: z.number().int(),
      produtoId: z.number().int(),
      codigo: z.string(),
      ean: z.string().nullable(),
      descricao: z.string(),
      ncm: z.string().nullable(),
      cfop: z.string().nullable(),
      unidade: z.string().nullable(),
      quantidade,
      precoUnitario: dinheiro,
      valorBruto: dinheiro,
      desconto: dinheiro,
      outros: dinheiro,
      valorLiquido: dinheiro,
    }),
  ),
  pagamentos: z.array(z.object({ forma: z.string().describe('Código tPag: 01 dinheiro, 03 crédito, 04 débito, 17 PIX...'), valor: dinheiro })),
});

const esquemaRespostaConferencia = z.object({
  periodo: z.object({ inicio: dia, fim: dia }).nullable(),
  naLista: z.number().int(),
  importadas: z.number().int(),
  faltando: z.array(
    z.object({
      linha: z.number().int(),
      chave: z.string(),
      numero: z.number().int().nullable(),
      serie: z.number().int().nullable(),
      dia: dia.nullable(),
      valorTotal: dinheiro.nullable(),
      extraido: z.boolean().describe('O Gerenciador já gravou o XML na pasta de extração.'),
    }),
  ),
  chavesInvalidas: z.array(
    z.object({
      linha: z.number().int(),
      numero: z.number().int().nullable(),
      serie: z.number().int().nullable(),
      chave: z.string().nullable(),
    }),
  ),
  valoresDiferentes: z.array(
    z.object({
      linha: z.number().int(),
      chave: z.string(),
      numero: z.number().int().nullable(),
      serie: z.number().int().nullable(),
      naLista: dinheiro.nullable(),
      importado: dinheiro,
    }),
  ),
  valorNaLista: dinheiro,
  valorImportadoNaLista: dinheiro,
  valorImportado: dinheiro,
  somaConfere: z.boolean(),
  foraDaLista: z.number().int(),
});

const esquemaRespostaCaixa = z.object({
  ultimaVenda: z.object({ preco: dinheiro, vendidoEm: instante, emPromocao: z.boolean() }).nullable(),
  vendidos7Dias: quantidade,
  unidade: z.string().nullable(),
  gondola: z.object({ preco: dinheiro, coletadoEm: instante, emPromocao: z.boolean() }).nullable(),
  divergencia: z.enum(['caixa_acima', 'caixa_abaixo']).nullable(),
});

/** No OpenAPI 3.0, um enum nullable só aceita null se o null estiver na lista. */
function respostaCaixa() {
  const resposta = respostaJson('O caixa do produto.', esquemaRespostaCaixa);
  const esquema = resposta.content['application/json'].schema as unknown as {
    properties: { divergencia: { enum: (string | null)[] } };
  };
  esquema.properties.divergencia.enum.push(null);
  return resposta;
}

const seguranca = [{ bearerAuth: [] as string[] }];

const parametroId = {
  name: 'id',
  in: 'path',
  required: true,
  description: 'Id da loja.',
  schema: { type: 'integer', minimum: 1 },
};

function respostaNaoAutenticado() {
  return respostaJson('Token ausente, inválido ou expirado.', esquemaRespostaErro);
}

const respostasComuns = {
  '401': respostaNaoAutenticado(),
  '500': respostaJson('Erro interno inesperado.', esquemaRespostaErro),
};

const corpoLoteNfce = {
  required: true,
  content: { 'application/json': { schema: schemaOpenApi(esquemaLoteNfce, 'input') } },
};

const descricaoLote =
  'O corpo pode vir com `Content-Encoding: gzip`; o limite é de 100 MB depois de descompactar.';

const respostasLote = {
  '400': respostaJson('O corpo é um gzip corrompido ou um JSON inválido.', esquemaRespostaErro),
  '404': respostaJson('Loja não encontrada.', esquemaRespostaErro),
  '409': respostaJson('Há notas de um CNPJ que já pertence a outra loja.', esquemaRespostaErro),
  '413': respostaJson('O corpo, depois de descompactado, excede 100 MB.', esquemaRespostaErro),
  '422': respostaJson('O lote ou a loja são inválidos.', esquemaRespostaValidacao),
};

function schemaOpenApi(esquema: z.ZodType, io: 'input' | 'output' = 'output') {
  return z.toJSONSchema(esquema, { target: 'openapi-3.0', io });
}

function respostaJson(descricao: string, esquema: z.ZodType) {
  return {
    description: descricao,
    content: {
      'application/json': {
        schema: schemaOpenApi(esquema),
      },
    },
  };
}

export const documentoOpenApi = {
  openapi: '3.0.3',
  info: {
    title: 'Coletor de Preços API',
    version: '1.0.0',
    description:
      'Documentação de POST /auth/cadastro, POST /auth/login e das rotas de NFC-e e de caixa do produto (todas com token bearer).',
  },
  // A API é publicada em /api (criarAppWeb); a raiz é do frontend.
  servers: [{ url: '/api' }],
  paths: {
    '/auth/cadastro': {
      post: {
        tags: ['Autenticação'],
        summary: 'Cria a primeira conta, a do administrador',
        description: 'Só funciona enquanto não há nenhuma conta. As outras são criadas pelo administrador em POST /usuarios.',
        operationId: 'cadastrar',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                ...schemaOpenApi(esquemaCadastroUsuario, 'input'),
                additionalProperties: true,
              },
            },
          },
        },
        responses: {
          '201': respostaJson('Usuário cadastrado.', esquemaRespostaUsuario),
          '400': respostaJson('O corpo contém JSON inválido.', esquemaRespostaErro),
          '403': respostaJson('Já existe uma conta: o cadastro é feito pelo administrador.', esquemaRespostaErro),
          '413': respostaJson('O corpo excede o limite de 100 KB.', esquemaRespostaErro),
          '422': respostaJson('O corpo ou os dados de cadastro são inválidos.', esquemaRespostaValidacao),
          '500': respostaJson('Erro interno inesperado.', esquemaRespostaErro),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Autenticação'],
        summary: 'Autentica um usuário',
        operationId: 'entrar',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                ...schemaOpenApi(esquemaLogin),
                additionalProperties: true,
              },
            },
          },
        },
        responses: {
          '200': respostaJson('Login realizado; retorna o token de acesso.', esquemaRespostaToken),
          '400': respostaJson('O corpo contém JSON inválido.', esquemaRespostaErro),
          '401': respostaJson('E-mail ou senha inválidos.', esquemaRespostaErro),
          '403': respostaJson('Conta desativada pelo administrador.', esquemaRespostaErro),
          '413': respostaJson('O corpo excede o limite de 100 KB.', esquemaRespostaErro),
          '422': respostaJson('O corpo não corresponde ao formato esperado.', esquemaRespostaValidacao),
          '500': respostaJson('Erro interno inesperado.', esquemaRespostaErro),
        },
      },
    },
    '/lojas/{id}/nfce/previa': {
      post: {
        tags: ['NFC-e'],
        summary: 'Mostra o que a importação das NFC-e faria, sem gravar',
        description: `Recebe os XMLs do Gerenciador de XML (Alterdata). ${descricaoLote}`,
        operationId: 'previaNfce',
        security: seguranca,
        parameters: [parametroId],
        requestBody: corpoLoteNfce,
        responses: {
          '200': respostaJson('Prévia da importação.', esquemaRespostaPreviaNfce),
          ...respostasLote,
          ...respostasComuns,
        },
      },
    },
    '/lojas/{id}/nfce': {
      post: {
        tags: ['NFC-e'],
        summary: 'Importa um lote de XMLs de NFC-e',
        description: `Grava notas, itens e pagamentos, lança as vendas no estoque e registra os preços pagos. ${descricaoLote} Reenviar o mesmo lote é seguro: a nota já importada é pulada.`,
        operationId: 'importarNfce',
        security: seguranca,
        parameters: [parametroId],
        requestBody: corpoLoteNfce,
        responses: {
          '201': respostaJson('Importou algo; devolve o resultado.', esquemaResultadoImportacaoNfce),
          '200': respostaJson(
            'Nada era novo: `importacaoId` vem null e nenhuma importação é criada.',
            esquemaResultadoImportacaoNfce,
          ),
          ...respostasLote,
          ...respostasComuns,
        },
      },
      get: {
        tags: ['NFC-e'],
        summary: 'Lista as NFC-e importadas da loja',
        operationId: 'listarNfce',
        security: seguranca,
        parameters: [
          parametroId,
          {
            name: 'inicio',
            in: 'query',
            required: false,
            description: 'Primeiro dia (AAAA-MM-DD, no fuso da loja), inclusive.',
            schema: { type: 'string', format: 'date' },
          },
          {
            name: 'fim',
            in: 'query',
            required: false,
            description: 'Último dia (AAAA-MM-DD, no fuso da loja), inclusive.',
            schema: { type: 'string', format: 'date' },
          },
          {
            name: 'limite',
            in: 'query',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
          },
          {
            name: 'deslocamento',
            in: 'query',
            required: false,
            schema: { type: 'integer', minimum: 0, default: 0 },
          },
        ],
        responses: {
          '200': respostaJson('Notas da loja, as mais recentes primeiro.', z.array(esquemaRespostaResumoNfce)),
          '404': respostaJson('Loja não encontrada.', esquemaRespostaErro),
          '422': respostaJson('Loja ou filtro inválidos.', esquemaRespostaValidacao),
          ...respostasComuns,
        },
      },
    },
    '/lojas/{id}/nfce/conferencia': {
      post: {
        tags: ['NFC-e'],
        summary: 'Confere a planilha do Gerenciador de XML com as notas importadas',
        description:
          'O corpo é o arquivo .xls cru de "Exportar Excel" do Gerenciador de XML (Excel 97), com até 10 MB.',
        operationId: 'conferirNfce',
        security: seguranca,
        parameters: [parametroId],
        requestBody: {
          required: true,
          content: {
            'application/vnd.ms-excel': { schema: { type: 'string', format: 'binary' } },
            'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
          },
        },
        responses: {
          '200': respostaJson('Resultado da conferência.', esquemaRespostaConferencia),
          '404': respostaJson('Loja não encontrada.', esquemaRespostaErro),
          '413': respostaJson('A planilha excede 10 MB.', esquemaRespostaErro),
          '422': respostaJson('Planilha ausente, vazia ou que não é um .xls válido.', esquemaRespostaValidacao),
          ...respostasComuns,
        },
      },
    },
    '/lojas/{id}/nfce/{chave}': {
      get: {
        tags: ['NFC-e'],
        summary: 'Mostra uma NFC-e importada, com itens e pagamentos',
        operationId: 'buscarNfce',
        security: seguranca,
        parameters: [
          parametroId,
          {
            name: 'chave',
            in: 'path',
            required: true,
            description: 'Chave de acesso de 44 dígitos.',
            schema: { type: 'string' },
          },
        ],
        responses: {
          '200': respostaJson('A nota; o XML e os dados do consumidor não saem.', esquemaRespostaNfce),
          '404': respostaJson('A nota não é da loja (ou a loja não existe).', esquemaRespostaErro),
          '422': respostaJson('Chave de acesso inválida.', esquemaRespostaValidacao),
          ...respostasComuns,
        },
      },
    },
    '/lojas/{id}/produtos/{produtoId}/caixa': {
      get: {
        tags: ['NFC-e'],
        summary: 'Mostra o que o caixa da loja própria diz do produto',
        description:
          'Última venda, quantidade vendida em 7 dias e a última coleta de preço da gôndola. `divergencia` indica para que lado o caixa difere da gôndola.',
        operationId: 'caixaDoProduto',
        security: seguranca,
        parameters: [
          parametroId,
          {
            name: 'produtoId',
            in: 'path',
            required: true,
            description: 'Id do produto.',
            schema: { type: 'integer', minimum: 1 },
          },
        ],
        responses: {
          '200': respostaCaixa(),
          '404': respostaJson('Produto ou loja não encontrados.', esquemaRespostaErro),
          '422': respostaJson('A loja não é própria ou um id é inválido.', esquemaRespostaValidacao),
          ...respostasComuns,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
};
