import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Banco } from '../../infraestrutura/banco.js';
import type { Servicos } from '../../index.js';
import {
  type ArmazenamentoImagensMemoria,
  type CatalogoImagensFalso,
  cadastrarEEntrar,
  criarContextoDeTeste,
  JPEG_DE_TESTE,
  type LeitorEmbalagemFalso,
  leitura,
  type CompositorEcommerceFalso,
  type OpcoesContextoDeTeste,
  PNG_DE_TESTE,
  RecortadorFundoFalso,
} from '../auxiliares.js';
import { ErroIndisponivel, ErroValidacao } from '../../service/erros.js';

const URL_IMAGEM = /^\/imagens\/[0-9a-f-]{36}\.jpg$/;
const EAN_COCA = '7894900701517';
const EAN_COCA_ZERO = '7894900700398';
// Dentro da faixa de 7,89608E+12, o código do café no ERP.
const EAN_CAFE = '7896081234563';
// EAN válido, mas fora da faixa do ERP do café.
const EAN_FORA_DO_ERP = '7891000100103';

describe('identificar o produto pela foto e completar o cadastro', () => {
  let app: Express;
  let banco: Banco;
  let servicos: Servicos;
  let leitor: LeitorEmbalagemFalso;
  let compositor: CompositorEcommerceFalso;
  let catalogo: CatalogoImagensFalso;
  let imagensPublicas: ArmazenamentoImagensMemoria;
  let token: string;
  let lojaId: number;
  const ids: Record<'cafe' | 'coca' | 'cocaZero', number> = { cafe: 0, coca: 0, cocaZero: 0 };
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const fotografar = (consulta = '') =>
    request(app)
      .post(`/lojas/${lojaId}/identificacoes${consulta}`)
      .set(auth())
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from(JPEG_DE_TESTE));
  const prepararImagem = (id: number) => request(app).post(`/identificacoes/${id}/imagem`).set(auth());
  const previa = (id: number, corpo: object) => request(app).post(`/identificacoes/${id}/previa`).set(auth()).send(corpo);
  const confirmar = (id: number, corpo: object) =>
    request(app).post(`/identificacoes/${id}/confirmar`).set(auth()).send(corpo);
  const desfazer = (id: number) => request(app).post(`/identificacoes/${id}/desfazer`).set(auth());
  const cadastro = (produtoId: number) => request(app).get(`/produtos/${produtoId}/cadastro`).set(auth());

  /** Foto do café escolhida pelo repositor, já com a foto para e-commerce pronta. */
  async function identificacaoDoCafe(): Promise<number> {
    leitor.resposta = leitura({ marca: 'Pilão', codigoBarrasImpresso: EAN_CAFE, mesmoProduto: true });
    const { body } = await fotografar(`?produtoId=${ids.cafe}`);
    await prepararImagem(body.id);
    return body.id;
  }

  /** App com o cadastro de teste importado; os testes do Photoroom montam de novo, com o recorte falso. */
  async function preparar(opcoes: OpcoesContextoDeTeste = {}) {
    ({
      app,
      banco,
      servicos,
      leitor,
      compositor,
      catalogoImagens: catalogo,
      armazenamentoImagens: imagensPublicas,
    } = criarContextoDeTeste({ limiteDiarioIa: 3, ...opcoes }));
    token = await cadastrarEEntrar(app);
    const usuarioId = (banco.prepare('SELECT id FROM usuarios').get() as { id: number }).id;
    lojaId = servicos.lojas.criar({ nome: 'Minha loja', propria: true }).id;
    servicos.importacoes.importar(
      lojaId,
      {
        origem: 'cadastro.csv',
        vendas: [],
        produtos: [
          { codigo: '000010', ean: null, nome: 'CAFE PILAO 500G' },
          { codigo: '000011', ean: EAN_COCA, nome: 'REFRIG COCA COLA 2L' },
          { codigo: '000012', ean: null, nome: 'REFRIG COCA COLA ZERO 2L' },
          { codigo: '000013', ean: null, nome: 'AMAC. CONC. COMFORT 500ML' },
        ],
      },
      usuarioId,
    );
    servicos.importacoes.completarComErp(
      lojaId,
      [
        { codigo: '000010', categoria: 'MERCEARIA', subcategoria: 'CAFE', codigoBarrasErp: '7,89608E+12' },
        { codigo: '000011', categoria: 'BEBIDAS', subcategoria: 'REFRIGERANTE', codigoBarrasErp: null },
        { codigo: '000013', categoria: 'LIMPEZA', subcategoria: 'AMACIANTE', codigoBarrasErp: null },
      ],
      true,
    );
    const idPeloNome = (nome: string) =>
      (banco.prepare('SELECT id FROM produtos WHERE nome = ?').get(nome) as { id: number }).id;
    ids.cafe = idPeloNome('CAFE PILAO 500G');
    ids.coca = idPeloNome('REFRIG COCA COLA 2L');
    ids.cocaZero = idPeloNome('REFRIG COCA COLA ZERO 2L');
  }

  beforeEach(async () => {
    await preparar();
  });

  it('exige login', async () => {
    expect((await request(app).post(`/lojas/${lojaId}/identificacoes`).send(Buffer.from(JPEG_DE_TESTE))).status).toBe(
      401,
    );
    expect((await request(app).post('/identificacoes/1/confirmar').send({})).status).toBe(401);
    expect((await request(app).get('/produtos/1/cadastro')).status).toBe(401);
  });

  describe('identificar', () => {
    it('acha o produto pelo código de barras impresso que a IA leu', async () => {
      leitor.resposta = leitura({ nome: 'Refrigerante Coca-Cola 2L', codigoBarrasImpresso: EAN_COCA });

      const resposta = await fotografar();

      expect(resposta.status).toBe(201);
      expect(resposta.body).toMatchObject({
        id: expect.any(Number),
        resultado: 'encontrado',
        por: 'ean',
        aviso: null,
        leitura: { nome: 'REFRIGERANTE COCA-COLA 2L', codigoBarrasImpresso: EAN_COCA },
      });
      expect(resposta.body.produtos).toHaveLength(1);
      expect(resposta.body.produtos[0]).toMatchObject({ produto: { id: ids.coca }, codigo: '000011' });
      // A IA recebe a foto e as listas de categoria do ERP para escolher.
      expect(leitor.chamadas).toHaveLength(1);
      expect(leitor.chamadas[0]?.foto.tipo).toBe('image/jpeg');
      expect(leitor.chamadas[0]?.contexto).toEqual({
        produtoEsperado: null,
        categorias: [
          { categoria: 'BEBIDAS', subcategoria: 'REFRIGERANTE' },
          { categoria: 'LIMPEZA', subcategoria: 'AMACIANTE' },
          { categoria: 'MERCEARIA', subcategoria: 'CAFE' },
        ],
      });
    });

    it('acha pelo código interno da etiqueta de gôndola', async () => {
      leitor.resposta = leitura({ codigoEtiqueta: '10' });

      const resposta = await fotografar();

      expect(resposta.body).toMatchObject({ resultado: 'encontrado', por: 'codigo' });
      expect(resposta.body.produtos.map((item: { produto: { id: number } }) => item.produto.id)).toEqual([ids.cafe]);
    });

    it('ignora o código impresso que não é EAN válido e procura pelo nome', async () => {
      leitor.resposta = leitura({ codigoBarrasImpresso: '7894900701518', termosBusca: ['COCA COLA 2L'] });

      const resposta = await fotografar();

      expect(resposta.body).toMatchObject({ resultado: 'candidatos', por: 'nome' });
      expect(resposta.body.leitura.codigoBarrasImpresso).toBeNull();
    });

    it('sem código, mostra os candidatos pelo nome, do termo mais específico ao mais geral', async () => {
      leitor.resposta = leitura({ termosBusca: ['COCA COLA ZERO', 'COCA COLA'] });

      const resposta = await fotografar();

      expect(resposta.body).toMatchObject({ resultado: 'candidatos', por: 'nome' });
      expect(resposta.body.produtos.map((item: { produto: { id: number } }) => item.produto.id)).toEqual([
        ids.cocaZero,
        ids.coca,
      ]);
    });

    it('diz que não achou quando nada bate', async () => {
      leitor.resposta = leitura({ termosBusca: ['PRODUTO QUE NAO EXISTE'] });

      const resposta = await fotografar();

      expect(resposta.body).toMatchObject({ resultado: 'nao_encontrado', por: null, produtos: [] });
    });

    it('avisa quando a foto não mostra um produto', async () => {
      leitor.resposta = leitura({ ehProduto: false, termosBusca: ['COCA'] });

      const resposta = await fotografar();

      expect(resposta.body).toMatchObject({ resultado: 'nao_encontrado', aviso: expect.stringMatching(/produto/) });
    });

    it('com o produto já escolhido, a IA confere a foto com ele', async () => {
      leitor.resposta = leitura({ mesmoProduto: false });

      const resposta = await fotografar(`?produtoId=${ids.cafe}`);

      expect(resposta.body).toMatchObject({
        resultado: 'encontrado',
        por: 'escolhido',
        aviso: expect.stringMatching(/não parece ser/),
      });
      expect(resposta.body.produtos[0].produto.id).toBe(ids.cafe);
      expect(leitor.chamadas[0]?.contexto.produtoEsperado).toBe('CAFE PILAO 500G');
    });

    it('sem a IA, registra a foto e avisa para procurar pelo código de barras ou pelo nome', async () => {
      leitor.resposta = 'indisponivel';

      const resposta = await fotografar();

      expect(resposta.status).toBe(201);
      expect(resposta.body).toMatchObject({
        resultado: 'nao_encontrado',
        leitura: null,
        aviso: expect.stringMatching(/IA indisponível/),
      });
    });

    it('respeita o limite diário de chamadas à IA', async () => {
      leitor.resposta = leitura({ termosBusca: ['CAFE'] });
      for (let vez = 0; vez < 3; vez++) await fotografar();

      const resposta = await fotografar();

      expect(leitor.chamadas).toHaveLength(3);
      expect(resposta.body).toMatchObject({ leitura: null, aviso: expect.stringMatching(/limite diário/i) });
    });

    it('recusa o que não é foto, loja e produto inexistentes', async () => {
      const texto = await request(app)
        .post(`/lojas/${lojaId}/identificacoes`)
        .set(auth())
        .set('Content-Type', 'text/plain')
        .send('não é foto');

      expect(texto.status).toBe(422);
      expect((await request(app).post('/lojas/999/identificacoes').set(auth()).send(Buffer.from(JPEG_DE_TESTE))).status).toBe(
        404,
      );
      expect((await fotografar('?produtoId=999')).status).toBe(404);
      expect(leitor.chamadas).toHaveLength(0);
    });
  });

  describe('foto para e-commerce', () => {
    const CONTORNO = [
      { x: 10, y: 20 },
      { x: 300, y: 20 },
      { x: 300, y: 400 },
      { x: 10, y: 400 },
    ];

    it('monta a foto com o contorno do produto que a IA marcou, uma vez só, e publica em /imagens', async () => {
      leitor.resposta = leitura({ contorno: CONTORNO });
      const { body } = await fotografar(`?produtoId=${ids.cafe}`);

      const primeira = await prepararImagem(body.id);
      const segunda = await prepararImagem(body.id);

      expect(primeira.status).toBe(200);
      expect(primeira.body.imagem).toMatch(URL_IMAGEM);
      expect(segunda.body.imagem).toBe(primeira.body.imagem);
      expect(compositor.chamadas).toHaveLength(1);
      expect(compositor.chamadas[0]).toEqual({
        foto: { conteudo: new Uint8Array(JPEG_DE_TESTE), tipo: 'image/jpeg' },
        contorno: CONTORNO,
      });
      const arquivo = await request(app).get(primeira.body.imagem);
      expect(arquivo.status).toBe(200);
      expect(arquivo.headers['content-type']).toBe('image/jpeg');
    });

    it('a foto original não fica pública', async () => {
      await fotografar();

      // Só a foto e-commerce vai para a pasta pública.
      expect(imagensPublicas.arquivos.size).toBe(0);
    });

    it('sem a IA, a foto de e-commerce usa a foto inteira', async () => {
      leitor.resposta = 'indisponivel';
      const { body } = await fotografar(`?produtoId=${ids.cafe}`);

      const resposta = await prepararImagem(body.id);

      expect(resposta.status).toBe(200);
      expect(resposta.body.imagem).toMatch(URL_IMAGEM);
      expect(compositor.chamadas[0]?.contorno).toBeNull();
    });

    describe('com o Photoroom (PHOTOROOM_API_KEY)', () => {
      let recortador: RecortadorFundoFalso;

      beforeEach(async () => {
        recortador = new RecortadorFundoFalso();
        await preparar({ recortador });
        leitor.resposta = leitura({ contorno: CONTORNO });
      });

      it('recorta o fundo pelo Photoroom, sem usar o contorno da IA', async () => {
        const { body } = await fotografar(`?produtoId=${ids.cafe}`);

        const resposta = await prepararImagem(body.id);

        expect(resposta.status).toBe(200);
        expect(resposta.body.imagem).toMatch(URL_IMAGEM);
        expect(recortador.chamadas).toEqual([{ conteudo: new Uint8Array(JPEG_DE_TESTE), tipo: 'image/jpeg' }]);
        expect(compositor.recortes).toEqual([PNG_DE_TESTE]);
        expect(compositor.chamadas).toHaveLength(0);
      });

      it('também recorta quando a IA está fora do ar', async () => {
        leitor.resposta = 'indisponivel';
        const { body } = await fotografar(`?produtoId=${ids.cafe}`);

        expect((await prepararImagem(body.id)).status).toBe(200);
        expect(compositor.recortes).toHaveLength(1);
        expect(compositor.chamadas).toHaveLength(0);
      });

      it.each([
        ['fora do ar ou sem créditos', new ErroIndisponivel('Os créditos do serviço de recorte de fundo acabaram')],
        ['sem achar o produto na foto', new ErroValidacao('O serviço não conseguiu recortar o produto desta foto.')],
      ])('se o Photoroom falhar (%s), a foto sai pelo contorno da IA', async (_motivo, erro) => {
        recortador.resposta = erro;
        const { body } = await fotografar(`?produtoId=${ids.cafe}`);

        const resposta = await prepararImagem(body.id);

        expect(resposta.status).toBe(200);
        expect(resposta.body.imagem).toMatch(URL_IMAGEM);
        expect(compositor.chamadas).toEqual([
          { foto: { conteudo: new Uint8Array(JPEG_DE_TESTE), tipo: 'image/jpeg' }, contorno: CONTORNO },
        ]);
      });

      it('recorte vazio (todo transparente) também cai no contorno da IA', async () => {
        compositor.falhaRecorte = new ErroValidacao('Não foi possível achar o produto na foto.');
        const { body } = await fotografar(`?produtoId=${ids.cafe}`);

        expect((await prepararImagem(body.id)).status).toBe(200);
        expect(compositor.chamadas[0]?.contorno).toEqual(CONTORNO);
      });
    });
  });

  describe('prévia (dupla confirmação: foto e código de barras)', () => {
    it('confere o EAN lido e lista só os campos vazios que serão preenchidos', async () => {
      const id = await identificacaoDoCafe();

      const resposta = await previa(id, { produtoId: ids.cafe, ean: EAN_CAFE });

      expect(resposta.status).toBe(200);
      expect(resposta.body).toMatchObject({
        produto: { id: ids.cafe, nome: 'CAFE PILAO 500G', categoria: 'MERCEARIA', codigoBarrasErp: '7,89608E+12' },
        checagens: {
          digitoVerificador: true,
          erp: 'confere',
          outroProduto: null,
          cadastrado: 'vazio',
          impresso: 'confere',
        },
        bloqueio: null,
      });
      expect(resposta.body.alteracoes).toEqual([
        { campo: 'ean', valorAnterior: null, valorNovo: EAN_CAFE, origem: 'leitor' },
        { campo: 'marca', valorAnterior: null, valorNovo: 'PILAO', origem: 'ia' },
        { campo: 'imagem', valorAnterior: null, valorNovo: expect.stringMatching(URL_IMAGEM), origem: 'repositor' },
      ]);
    });

    it('bloqueia o EAN que não confere com o código do ERP', async () => {
      const id = await identificacaoDoCafe();

      const resposta = await previa(id, { produtoId: ids.cafe, ean: EAN_FORA_DO_ERP });

      expect(resposta.body.checagens).toMatchObject({ erp: 'nao_confere', impresso: 'nao_confere' });
      expect(resposta.body.bloqueio).toMatch(/não confere com o do ERP \(7,89608E\+12\)/);
      expect((await confirmar(id, { produtoId: ids.cafe, ean: EAN_FORA_DO_ERP })).status).toBe(422);
    });

    it('bloqueia o EAN que já é de outro produto', async () => {
      leitor.resposta = leitura({});
      const { body } = await fotografar(`?produtoId=${ids.cocaZero}`);

      const resposta = await previa(body.id, { produtoId: ids.cocaZero, ean: EAN_COCA });

      expect(resposta.body.checagens).toMatchObject({
        erp: 'sem_referencia',
        outroProduto: { id: ids.coca, nome: 'REFRIG COCA COLA 2L' },
        impresso: 'nao_lido',
      });
      expect(resposta.body.bloqueio).toMatch(/REFRIG COCA COLA 2L/);
      const confirmacao = await confirmar(body.id, { produtoId: ids.cocaZero, ean: EAN_COCA });
      expect(confirmacao.status).toBe(409);
    });

    it('bloqueia o código lido diferente do que o produto já tem', async () => {
      leitor.resposta = leitura({});
      const { body } = await fotografar(`?produtoId=${ids.coca}`);

      const resposta = await previa(body.id, { produtoId: ids.coca, ean: EAN_COCA_ZERO });

      expect(resposta.body.checagens.cadastrado).toBe('diferente');
      expect(resposta.body.bloqueio).toMatch(new RegExp(EAN_COCA));
    });

    it('recusa código de barras com dígito verificador errado', async () => {
      const id = await identificacaoDoCafe();

      const resposta = await previa(id, { produtoId: ids.cafe, ean: '7896081234560' });

      expect(resposta.body.checagens.digitoVerificador).toBe(false);
      expect(resposta.body.bloqueio).toMatch(/dígito verificador/i);
    });

    it('a IA sugere categoria e subcategoria só de dentro das listas do ERP', async () => {
      leitor.resposta = leitura({ marca: 'Coca-Cola', categoria: 'Bebidas', subcategoria: 'Refrigerante' });
      const { body } = await fotografar(`?produtoId=${ids.cocaZero}`);

      const resposta = await previa(body.id, { produtoId: ids.cocaZero, ean: EAN_COCA_ZERO });

      expect(resposta.body.alteracoes).toEqual([
        { campo: 'ean', valorAnterior: null, valorNovo: EAN_COCA_ZERO, origem: 'leitor' },
        { campo: 'marca', valorAnterior: null, valorNovo: 'COCA-COLA', origem: 'ia' },
        { campo: 'categoria', valorAnterior: null, valorNovo: 'BEBIDAS', origem: 'ia' },
        { campo: 'subcategoria', valorAnterior: null, valorNovo: 'REFRIGERANTE', origem: 'ia' },
      ]);
    });

    it('não usa o que a IA leu quando ela acha que a foto é de outro produto', async () => {
      leitor.resposta = leitura({ marca: 'Melitta', mesmoProduto: false });
      const { body } = await fotografar(`?produtoId=${ids.cafe}`);

      const resposta = await previa(body.id, { produtoId: ids.cafe, ean: EAN_CAFE });

      expect(resposta.body.alteracoes.map((alteracao: { campo: string }) => alteracao.campo)).toEqual(['ean']);
    });
  });

  describe('confirmar e desfazer', () => {
    it('mostra o que falta no cadastro do produto', async () => {
      const resposta = await cadastro(ids.cafe);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({
        produto: expect.objectContaining({ id: ids.cafe, categoria: 'MERCEARIA', subcategoria: 'CAFE' }),
        imagemEcommerce: null,
        pendencias: ['ean', 'marca', 'imagem'],
      });
      expect((await cadastro(999)).status).toBe(404);
    });

    it('grava só os campos vazios, a foto e-commerce e o histórico de cada campo', async () => {
      const id = await identificacaoDoCafe();

      const resposta = await confirmar(id, { produtoId: ids.cafe, ean: EAN_CAFE });

      expect(resposta.status).toBe(200);
      expect(resposta.body.produto).toMatchObject({ ean: EAN_CAFE, marca: 'PILAO', categoria: 'MERCEARIA' });
      expect(resposta.body.alteracoes.map((alteracao: { campo: string }) => alteracao.campo)).toEqual([
        'ean',
        'marca',
        'imagem',
      ]);
      const situacao = await cadastro(ids.cafe);
      expect(situacao.body).toMatchObject({ pendencias: [], imagemEcommerce: expect.stringMatching(URL_IMAGEM) });
      expect((await request(app).get(`/produtos/${ids.cafe}/imagem`).set(auth())).body.imagem).toEqual({
        url: situacao.body.imagemEcommerce,
        origem: 'foto',
      });
      expect(
        banco.prepare('SELECT campo, origem, usuario_id IS NOT NULL AS comUsuario FROM alteracoes_produto').all(),
      ).toEqual([
        { campo: 'ean', origem: 'leitor', comUsuario: 1 },
        { campo: 'marca', origem: 'ia', comUsuario: 1 },
        { campo: 'imagem', origem: 'repositor', comUsuario: 1 },
      ]);
    });

    it('o repositor pode recusar o que a IA sugeriu', async () => {
      const id = await identificacaoDoCafe();

      const resposta = await confirmar(id, { produtoId: ids.cafe, ean: EAN_CAFE, recusados: ['marca'] });

      expect(resposta.body.produto).toMatchObject({ ean: EAN_CAFE, marca: null });
    });

    it('o repositor pode recusar a foto de e-commerce que não ficou boa', async () => {
      const id = await identificacaoDoCafe();

      const resposta = await confirmar(id, { produtoId: ids.cafe, ean: EAN_CAFE, recusados: ['imagem'] });

      expect(resposta.status).toBe(200);
      expect(resposta.body.alteracoes.map((alteracao: { campo: string }) => alteracao.campo)).toEqual(['ean', 'marca']);
      expect((await cadastro(ids.cafe)).body).toMatchObject({ imagemEcommerce: null, pendencias: ['imagem'] });
    });

    it('não confirma a mesma identificação duas vezes', async () => {
      const id = await identificacaoDoCafe();
      await confirmar(id, { produtoId: ids.cafe, ean: EAN_CAFE });

      const segunda = await confirmar(id, { produtoId: ids.cafe, ean: EAN_CAFE });

      expect(segunda.status).toBe(409);
      expect((await request(app).post('/identificacoes/999/confirmar').set(auth()).send({ produtoId: 1, ean: EAN_CAFE })).status).toBe(404);
    });

    it('a foto e-commerce substitui a do Open Food Facts, e desfazer a traz de volta', async () => {
      catalogo.respostas.set(EAN_COCA, { situacao: 'encontrada', arquivo: { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' } });
      const doCatalogo = (await request(app).get(`/produtos/${ids.coca}/imagem`).set(auth())).body.imagem;
      expect(doCatalogo).toMatchObject({ origem: 'openfoodfacts' });
      leitor.resposta = leitura({});
      const { body } = await fotografar(`?produtoId=${ids.coca}`);
      await prepararImagem(body.id);

      await confirmar(body.id, { produtoId: ids.coca, ean: EAN_COCA });
      expect((await request(app).get(`/produtos/${ids.coca}/imagem`).set(auth())).body.imagem.origem).toBe('foto');
      await desfazer(body.id);

      expect((await request(app).get(`/produtos/${ids.coca}/imagem`).set(auth())).body.imagem).toEqual(doCatalogo);
    });

    it('desfazer volta os campos que ainda estão com o valor gravado', async () => {
      const id = await identificacaoDoCafe();
      await confirmar(id, { produtoId: ids.cafe, ean: EAN_CAFE });
      // Alguém mudou a marca depois da confirmação: desfazer não mexe nela.
      banco.prepare("UPDATE produtos SET marca = 'PILAO TRADICIONAL' WHERE id = ?").run(ids.cafe);

      const resposta = await desfazer(id);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toMatchObject({ desfeitas: 2, produto: { ean: null, marca: 'PILAO TRADICIONAL' } });
      expect((await cadastro(ids.cafe)).body.pendencias).toEqual(['ean', 'imagem']);
      expect((await desfazer(id)).status).toBe(409);
    });
  });
});
