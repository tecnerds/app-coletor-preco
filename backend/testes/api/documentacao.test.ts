import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';
import { chaveDe, xmlNfce } from '../fixtures/nfce.js';
import { relatorioDoGerenciador } from '../fixtures/relatorio-xml.js';

describe('documentação OpenAPI', () => {
  it('serve Swagger UI e documenta o fluxo de login de ponta a ponta', async () => {
    const { app } = criarContextoDeTeste();

    const interfaceSwagger = await request(app).get('/docs').redirects(1).expect(200);
    expect(interfaceSwagger.text).toContain('swagger-ui');
    const inicializacaoSwagger = await request(app).get('/docs/swagger-ui-init.js').expect(200);
    expect(inicializacaoSwagger.text).toContain('/auth/login');

    const respostaOpenApi = await request(app).get('/openapi.json').expect(200);
    const especificacao = respostaOpenApi.body;
    expect(especificacao.openapi).toBe('3.0.3');
    // A API responde em /api; sem isso, o "Try it out" chamaria a raiz, que é do frontend.
    expect(especificacao.servers).toEqual([{ url: '/api' }]);
    expect(Object.keys(especificacao.paths)).toEqual([
      '/auth/cadastro',
      '/auth/login',
      '/lojas/{id}/nfce/previa',
      '/lojas/{id}/nfce',
      '/lojas/{id}/nfce/conferencia',
      '/lojas/{id}/nfce/{chave}',
      '/lojas/{id}/produtos/{produtoId}/caixa',
    ]);
    expect(Object.keys(especificacao.paths['/auth/cadastro'])).toEqual(['post']);
    expect(especificacao.paths['/auth/cadastro'].post.requestBody.content['application/json'].schema).toMatchObject({
      type: 'object',
      required: ['nome', 'email', 'senha'],
      properties: {
        nome: { type: 'string' },
        email: { type: 'string', format: 'email' },
        senha: { type: 'string', minLength: 8 },
      },
      additionalProperties: true,
    });
    expect(
      especificacao.paths['/auth/cadastro'].post.responses['201'].content['application/json'].schema.properties,
    ).toMatchObject({
      id: { type: 'integer' },
      nome: { type: 'string' },
      email: { type: 'string' },
      perfil: { type: 'string', enum: ['admin', 'repositor'] },
      ativo: { type: 'boolean' },
      criadoEm: { type: 'string' },
    });
    expect(Object.keys(especificacao.paths['/auth/login'])).toEqual(['post']);
    expect(especificacao.paths['/auth/login'].post.requestBody.content['application/json'].schema).toMatchObject({
      type: 'object',
      required: ['email', 'senha'],
      properties: {
        email: { type: 'string' },
        senha: { type: 'string' },
      },
      additionalProperties: true,
    });
    expect(
      especificacao.paths['/auth/login'].post.responses['200'].content['application/json'].schema.properties,
    ).toEqual({ tokenAcesso: { type: 'string' } });

    const credenciais = { nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-forte-1' };
    const cadastro = await request(app).post('/auth/cadastro').send(credenciais).expect(201);
    expect(cadastro.body).toEqual({
      id: expect.any(Number),
      nome: credenciais.nome,
      email: credenciais.email,
      perfil: 'admin',
      ativo: true,
      criadoEm: expect.any(String),
    });
    const login = await request(app).post('/auth/login').send({
      email: credenciais.email,
      senha: credenciais.senha,
    });

    expect(login.status).toBe(200);
    expect(login.body).toEqual({ tokenAcesso: expect.any(String) });
  });
});

describe('documentação OpenAPI da NFC-e', () => {
  const lote = {
    arquivos: [
      {
        nome: 'Autorizados/n101.xml',
        conteudo: xmlNfce({
          numero: 101,
          dhEmi: '2026-11-01T09:17:16-03:00',
          itens: [{ cProd: '3', xProd: 'CAFE EXEMPLO 250G', NCM: '09012100', qCom: '2.0000', vUnCom: '14.95', vProd: '29.90' }],
        }),
      },
    ],
  };

  async function lerEspecificacao() {
    const { app } = criarContextoDeTeste();
    return { app, especificacao: (await request(app).get('/openapi.json').expect(200)).body };
  }

  it('exige o token bearer nas rotas novas e só nelas', async () => {
    const { especificacao } = await lerEspecificacao();

    expect(especificacao.components.securitySchemes.bearerAuth).toEqual({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    const operacoes = [
      especificacao.paths['/lojas/{id}/nfce/previa'].post,
      especificacao.paths['/lojas/{id}/nfce'].post,
      especificacao.paths['/lojas/{id}/nfce'].get,
      especificacao.paths['/lojas/{id}/nfce/{chave}'].get,
      especificacao.paths['/lojas/{id}/nfce/conferencia'].post,
      especificacao.paths['/lojas/{id}/produtos/{produtoId}/caixa'].get,
    ];
    for (const operacao of operacoes) {
      expect(operacao.security).toEqual([{ bearerAuth: [] }]);
      expect(operacao.responses['401']).toBeDefined();
    }
    expect(especificacao.paths['/auth/login'].post.security).toBeUndefined();
  });

  it('documenta a prévia e a importação com o lote de arquivos', async () => {
    const { especificacao } = await lerEspecificacao();
    const previa = especificacao.paths['/lojas/{id}/nfce/previa'].post;
    const importacao = especificacao.paths['/lojas/{id}/nfce'].post;

    expect(previa.parameters).toEqual([expect.objectContaining({ name: 'id', in: 'path', required: true })]);
    expect(previa.requestBody.content['application/json'].schema.properties.arquivos).toMatchObject({
      type: 'array',
      minItems: 1,
      maxItems: 50000,
      items: { required: ['nome', 'conteudo'], properties: { nome: { type: 'string' }, conteudo: { type: 'string' } } },
    });
    expect(previa.description).toContain('gzip');
    expect(previa.description).toContain('100 MB');
    expect(Object.keys(previa.responses)).toEqual(
      expect.arrayContaining(['200', '400', '401', '404', '409', '413', '422']),
    );
    expect(previa.responses['400'].content['application/json'].schema.properties.erro).toBeDefined();
    expect(previa.responses['200'].content['application/json'].schema.properties.valorTotal).toMatchObject({ type: 'string' });
    expect(previa.responses['200'].content['application/json'].schema.properties.periodo.nullable).toBe(true);

    expect(importacao.requestBody.content['application/json'].schema).toEqual(
      previa.requestBody.content['application/json'].schema,
    );
    expect(importacao.responses['201'].content['application/json'].schema.properties.importacaoId).toMatchObject({
      type: 'integer',
    });
    expect(importacao.responses['200'].description).toContain('importacaoId');
    expect(importacao.responses['200'].content['application/json'].schema.properties.importacaoId.nullable).toBe(true);
    expect(Object.keys(importacao.responses)).toEqual(expect.arrayContaining(['409', '413', '422']));
  });

  it('documenta a listagem com o filtro e a nota com itens e pagamentos', async () => {
    const { especificacao } = await lerEspecificacao();
    const listagem = especificacao.paths['/lojas/{id}/nfce'].get;
    const nota = especificacao.paths['/lojas/{id}/nfce/{chave}'].get;

    const consulta = Object.fromEntries(
      listagem.parameters.filter((p: { in: string }) => p.in === 'query').map((p: { name: string }) => [p.name, p]),
    );
    expect(Object.keys(consulta)).toEqual(['inicio', 'fim', 'limite', 'deslocamento']);
    expect(consulta.limite.schema).toMatchObject({ type: 'integer', minimum: 1, maximum: 200, default: 50 });
    expect(consulta.inicio.schema).toMatchObject({ type: 'string', format: 'date' });
    const itensListagem = listagem.responses['200'].content['application/json'].schema;
    expect(itensListagem.type).toBe('array');
    expect(itensListagem.items.properties.valorTotal).toMatchObject({ type: 'string' });

    expect(nota.parameters.map((p: { name: string }) => p.name)).toEqual(['id', 'chave']);
    const esquemaNota = nota.responses['200'].content['application/json'].schema;
    expect(esquemaNota.properties.itens.items.properties.quantidade).toMatchObject({ type: 'string' });
    expect(esquemaNota.properties.itens.items.properties.ean.nullable).toBe(true);
    expect(esquemaNota.properties.pagamentos.items.properties).toHaveProperty('forma');
    expect(esquemaNota.properties.tributos.nullable).toBe(true);
    expect(Object.keys(nota.responses)).toEqual(expect.arrayContaining(['200', '401', '404', '422']));
  });

  it('documenta a conferência como planilha .xls crua de até 10 MB', async () => {
    const { especificacao } = await lerEspecificacao();
    const conferencia = especificacao.paths['/lojas/{id}/nfce/conferencia'].post;

    expect(Object.keys(conferencia.requestBody.content)).toEqual(['application/vnd.ms-excel', 'application/octet-stream']);
    expect(conferencia.requestBody.content['application/vnd.ms-excel'].schema).toEqual({ type: 'string', format: 'binary' });
    expect(conferencia.requestBody.required).toBe(true);
    expect(conferencia.description).toContain('10 MB');
    expect(Object.keys(conferencia.responses)).toEqual(expect.arrayContaining(['200', '401', '413', '422']));
  });

  it('documenta o caixa do produto com o enum da divergência', async () => {
    const { especificacao } = await lerEspecificacao();
    const caixa = especificacao.paths['/lojas/{id}/produtos/{produtoId}/caixa'].get;

    const esquema = caixa.responses['200'].content['application/json'].schema;
    expect(esquema.properties.divergencia).toMatchObject({ enum: ['caixa_acima', 'caixa_abaixo', null], nullable: true });
    expect(esquema.properties.ultimaVenda.nullable).toBe(true);
    expect(esquema.properties.gondola.nullable).toBe(true);
    expect(caixa.parameters.map((p: { name: string }) => p.name)).toEqual(['id', 'produtoId']);
    expect(Object.keys(caixa.responses)).toEqual(expect.arrayContaining(['200', '401', '404', '422']));
  });

  it('as chaves documentadas nas respostas são as das respostas reais', async () => {
    const { app, especificacao } = await lerEspecificacao();
    const token = await cadastrarEEntrar(app);
    const auth = { Authorization: `Bearer ${token}` };
    const lojaId: number = (await request(app).post('/lojas').set(auth).send({ nome: 'Própria', propria: true })).body.id;
    const chaves = (esquema: { properties: object }) => Object.keys(esquema.properties).sort();
    const documentado = (operacao: { responses: Record<string, { content: Record<string, { schema: never }> }> }, status: string) =>
      operacao.responses[status]?.content['application/json']?.schema as never;

    const previa = await request(app).post(`/lojas/${lojaId}/nfce/previa`).set(auth).send(lote).expect(200);
    expect(chaves(documentado(especificacao.paths['/lojas/{id}/nfce/previa'].post, '200'))).toEqual(Object.keys(previa.body).sort());

    const importacao = await request(app).post(`/lojas/${lojaId}/nfce`).set(auth).send(lote).expect(201);
    expect(chaves(documentado(especificacao.paths['/lojas/{id}/nfce'].post, '201'))).toEqual(Object.keys(importacao.body).sort());

    const listagem = await request(app).get(`/lojas/${lojaId}/nfce`).set(auth).expect(200);
    const esquemaListagem = documentado(especificacao.paths['/lojas/{id}/nfce'].get, '200') as unknown as { items: { properties: object } };
    expect(chaves(esquemaListagem.items)).toEqual(Object.keys(listagem.body[0]).sort());

    const nota = await request(app).get(`/lojas/${lojaId}/nfce/${chaveDe({ numero: 101 })}`).set(auth).expect(200);
    const esquemaNota = documentado(especificacao.paths['/lojas/{id}/nfce/{chave}'].get, '200') as unknown as {
      properties: { itens: { items: { properties: object } }; pagamentos: { items: { properties: object } } };
    };
    expect(chaves(esquemaNota as never)).toEqual(Object.keys(nota.body).sort());
    expect(chaves(esquemaNota.properties.itens.items)).toEqual(Object.keys(nota.body.itens[0]).sort());
    expect(chaves(esquemaNota.properties.pagamentos.items)).toEqual(Object.keys(nota.body.pagamentos[0]).sort());

    const planilha = relatorioDoGerenciador([
      { situacao: 'Extraido', emissao: '01/11/2026', numero: 101, serie: 1, valor: 29.9, chave: chaveDe({ numero: 101 }) },
      { emissao: '02/11/2026', numero: 103, serie: 1, valor: 5.5, chave: chaveDe({ numero: 103 }) },
    ]);
    const conferencia = await request(app)
      .post(`/lojas/${lojaId}/nfce/conferencia`)
      .set(auth)
      .set('Content-Type', 'application/vnd.ms-excel')
      .serialize((dado) => dado)
      .send(Buffer.from(planilha))
      .expect(200);
    const esquemaConferencia = documentado(especificacao.paths['/lojas/{id}/nfce/conferencia'].post, '200') as unknown as {
      properties: { faltando: { items: { properties: object } } };
    };
    expect(chaves(esquemaConferencia as never)).toEqual(Object.keys(conferencia.body).sort());
    expect(chaves(esquemaConferencia.properties.faltando.items)).toEqual(Object.keys(conferencia.body.faltando[0]).sort());

    const produtoId: number = nota.body.itens[0].produtoId;
    const caixa = await request(app).get(`/lojas/${lojaId}/produtos/${produtoId}/caixa`).set(auth).expect(200);
    expect(chaves(documentado(especificacao.paths['/lojas/{id}/produtos/{produtoId}/caixa'].get, '200'))).toEqual(
      Object.keys(caixa.body).sort(),
    );
  });
});
