import { Router } from 'express';
import type { ServicoImagemProduto } from '../../service/servico-imagem-produto.js';
import { esquemaParametroId } from '../esquemas.js';
import { formatarImagemProduto } from '../formatacao.js';

/** Montado em /produtos/:id/imagem, atrás da autenticação. */
export function criarRotasImagemProduto(servico: ServicoImagemProduto): Router {
  // mergeParams: o :id do produto vem do ponto de montagem.
  const rotas = Router({ mergeParams: true });

  rotas.get('/', async (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const imagem = await servico.obter(id);
    res.json({ imagem: imagem && formatarImagemProduto(imagem) });
  });

  return rotas;
}

/**
 * Montado em /imagens, sem autenticação: a tag <img> não envia o token. Os nomes são aleatórios,
 * e o arquivo nunca muda (foto nova ganha nome novo), então pode ficar em cache para sempre.
 */
export function criarRotasArquivosImagem(servico: ServicoImagemProduto): Router {
  const rotas = Router();

  rotas.get('/:arquivo', (req, res) => {
    const { conteudo, tipo } = servico.lerArquivo(req.params.arquivo);
    res.type(tipo).set('Cache-Control', 'public, max-age=31536000, immutable').send(Buffer.from(conteudo));
  });

  return rotas;
}
