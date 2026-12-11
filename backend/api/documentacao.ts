import { z } from 'zod';
import { esquemaCadastroUsuario, esquemaLogin } from './esquemas.js';

const esquemaRespostaToken = z.object({
  tokenAcesso: z.string(),
});

const esquemaRespostaUsuario = z.object({
  id: z.number().int(),
  nome: z.string(),
  email: z.string(),
  criadoEm: z.string(),
});

const esquemaRespostaErro = z.object({
  erro: z.string(),
});

const esquemaRespostaValidacao = z.object({
  erro: z.string(),
  detalhes: z.array(z.object({ campo: z.string(), mensagem: z.string() })).optional(),
});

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
    description: 'Documentação piloto de POST /auth/cadastro e POST /auth/login.',
  },
  paths: {
    '/auth/cadastro': {
      post: {
        tags: ['Autenticação'],
        summary: 'Cadastra um usuário',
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
          '409': respostaJson('Já existe um usuário com este e-mail.', esquemaRespostaErro),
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
          '413': respostaJson('O corpo excede o limite de 100 KB.', esquemaRespostaErro),
          '422': respostaJson('O corpo não corresponde ao formato esperado.', esquemaRespostaValidacao),
          '500': respostaJson('Erro interno inesperado.', esquemaRespostaErro),
        },
      },
    },
  },
};
