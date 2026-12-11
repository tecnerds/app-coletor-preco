import express, { Router } from 'express';
import { TAMANHO_MAXIMO_FOTO, type ServicoIdentificacao } from '../../service/servico-identificacao.js';
import {
  esquemaConfirmacaoCadastro,
  esquemaConsultaIdentificacao,
  esquemaParametroId,
  esquemaPedidoCadastro,
} from '../esquemas.js';
import {
  enderecoImagem,
  formatarAlteracao,
  formatarIdentificacao,
  formatarPreviaCadastro,
  formatarSituacaoCadastro,
} from '../formatacao.js';

/** Montado em /lojas/:id/identificacoes, atrás da autenticação. */
export function criarRotasIdentificacoesDaLoja(servico: ServicoIdentificacao): Router {
  // mergeParams: o :id da loja vem do ponto de montagem.
  const rotas = Router({ mergeParams: true });

  // O corpo é a própria foto; o tipo é conferido pelo conteúdo, então aceita qualquer Content-Type.
  rotas.post('/', express.raw({ type: () => true, limit: TAMANHO_MAXIMO_FOTO }), async (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const { produtoId } = esquemaConsultaIdentificacao.parse(req.query);
    const foto = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : new Uint8Array(0);
    const resultado = await servico.identificar(id, res.locals.usuarioId as number, foto, produtoId);
    res.status(201).json(formatarIdentificacao(resultado));
  });

  return rotas;
}

/** Montado em /identificacoes, atrás da autenticação. */
export function criarRotasIdentificacoes(servico: ServicoIdentificacao): Router {
  const rotas = Router();

  rotas.post('/:id/imagem', async (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json({ imagem: enderecoImagem(await servico.prepararImagem(id)) });
  });

  rotas.post('/:id/previa', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(formatarPreviaCadastro(servico.previa(id, esquemaPedidoCadastro.parse(req.body))));
  });

  rotas.post('/:id/confirmar', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const pedido = esquemaConfirmacaoCadastro.parse(req.body);
    const { produto, alteracoes } = servico.confirmar(id, res.locals.usuarioId as number, pedido);
    res.json({ produto, alteracoes: alteracoes.map(formatarAlteracao) });
  });

  rotas.post('/:id/desfazer', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.desfazer(id));
  });

  return rotas;
}

/** Montado em /produtos/:id/cadastro, atrás da autenticação. */
export function criarRotasCadastroProduto(servico: ServicoIdentificacao): Router {
  const rotas = Router({ mergeParams: true });

  rotas.get('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(formatarSituacaoCadastro(servico.situacaoDoCadastro(id)));
  });

  return rotas;
}
