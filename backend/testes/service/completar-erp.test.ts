import { describe, expect, it } from 'vitest';
import { ErroNaoEncontrado } from '../../service/erros.js';
import type { DadosProdutoErp } from '../../service/tipos.js';
import { criarContextoDeTeste } from '../auxiliares.js';

async function prepararLoja() {
  const contexto = criarContextoDeTeste();
  const { servicos } = contexto;
  const usuario = await servicos.autenticacao.cadastrar({
    nome: 'Dono',
    email: 'dono@exemplo.com',
    senha: 'senha-segura-123',
  });
  const loja = servicos.lojas.criar({ nome: 'Minha loja', propria: true });
  servicos.importacoes.importar(
    loja.id,
    {
      origem: 'cadastro.csv',
      vendas: [],
      produtos: [
        { codigo: '000010', ean: null, nome: 'CAFE PILAO 500G' },
        { codigo: '000011', ean: '7894900701517', nome: 'COCA COLA 2L' },
      ],
    },
    usuario.id,
  );
  const idDoCodigo = (codigo: string) =>
    (
      contexto.banco
        .prepare('SELECT produto_id AS id FROM codigos_produto_loja WHERE loja_id = ? AND codigo = ?')
        .get(loja.id, codigo) as { id: number }
    ).id;
  return { ...contexto, loja, usuario, idDoCodigo };
}

const dadosCafe: DadosProdutoErp = {
  codigo: '000010',
  categoria: 'MERCEARIA',
  subcategoria: 'CAFE',
  codigoBarrasErp: '7,89608E+12',
};

describe('completar o cadastro com os dados do ERP', () => {
  it('preenche categoria, subcategoria e o código de barras do ERP dos produtos da loja', async () => {
    const { servicos, loja, idDoCodigo } = await prepararLoja();

    const resultado = servicos.importacoes.completarComErp(loja.id, [dadosCafe], true);

    expect(resultado).toEqual({
      linhas: 1,
      naoEncontrados: 0,
      preenchidos: { categoria: 1, subcategoria: 1, codigoBarrasErp: 1 },
    });
    expect(servicos.produtos.buscarCadastro(idDoCodigo('000010'))).toMatchObject({
      nome: 'CAFE PILAO 500G',
      categoria: 'MERCEARIA',
      subcategoria: 'CAFE',
      codigoBarrasErp: '7,89608E+12',
    });
  });

  it('não troca o que já está preenchido', async () => {
    const { servicos, loja, idDoCodigo } = await prepararLoja();
    servicos.importacoes.completarComErp(loja.id, [dadosCafe], true);

    const resultado = servicos.importacoes.completarComErp(
      loja.id,
      [{ ...dadosCafe, categoria: 'OUTRA', subcategoria: null, codigoBarrasErp: '7,89999E+12' }],
      true,
    );

    expect(resultado.preenchidos).toEqual({ categoria: 0, subcategoria: 0, codigoBarrasErp: 0 });
    expect(servicos.produtos.buscarCadastro(idDoCodigo('000010'))).toMatchObject({
      categoria: 'MERCEARIA',
      subcategoria: 'CAFE',
      codigoBarrasErp: '7,89608E+12',
    });
  });

  it('na prévia conta o que seria preenchido, sem gravar', async () => {
    const { servicos, loja, idDoCodigo } = await prepararLoja();

    const resultado = servicos.importacoes.completarComErp(
      loja.id,
      [dadosCafe, { ...dadosCafe, codigo: '999999' }],
      false,
    );

    expect(resultado).toEqual({
      linhas: 2,
      naoEncontrados: 1,
      preenchidos: { categoria: 1, subcategoria: 1, codigoBarrasErp: 1 },
    });
    expect(servicos.produtos.buscarCadastro(idDoCodigo('000010'))).toMatchObject({
      categoria: null,
      subcategoria: null,
      codigoBarrasErp: null,
    });
  });

  it('só aceita loja própria', async () => {
    const { servicos } = await prepararLoja();
    const concorrente = servicos.lojas.criar({ nome: 'Concorrente', propria: false });

    expect(() => servicos.importacoes.completarComErp(concorrente.id, [dadosCafe], true)).toThrow();
    expect(() => servicos.importacoes.completarComErp(999, [dadosCafe], true)).toThrow(ErroNaoEncontrado);
  });
});
