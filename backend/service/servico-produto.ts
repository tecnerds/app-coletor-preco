import { validarEan } from './ean.js';
import { ErroNaoEncontrado } from './erros.js';
import type { RepositorioProdutoPorta } from './portas/repositorios.js';
import { textoObrigatorio, textoOpcional } from './texto.js';
import type { CadastroProduto, Produto } from './tipos.js';

export class ServicoProduto {
  constructor(private readonly repositorioProduto: RepositorioProdutoPorta) {}

  criar(dados: { ean: string; nome: string; marca?: string | null; unidade?: string | null }): Produto {
    return this.repositorioProduto.inserir({
      ean: validarEan(dados.ean),
      nome: textoObrigatorio(dados.nome, 'Nome'),
      marca: textoOpcional(dados.marca),
      unidade: textoOpcional(dados.unidade),
    });
  }

  pesquisar(termo = ''): Produto[] {
    return this.repositorioProduto.pesquisarPorNome(termo.trim());
  }

  buscarPorEan(ean: string): Produto {
    const produto = this.repositorioProduto.buscarPorEan(validarEan(ean));
    if (!produto) throw new ErroNaoEncontrado('Produto não encontrado');
    return produto;
  }

  buscarPorId(id: number): Produto {
    const produto = this.repositorioProduto.buscarPorId(id);
    if (!produto) throw new ErroNaoEncontrado('Produto não encontrado');
    return produto;
  }

  buscarCadastro(id: number): CadastroProduto {
    const cadastro = this.repositorioProduto.buscarCadastro(id);
    if (!cadastro) throw new ErroNaoEncontrado('Produto não encontrado');
    return cadastro;
  }
}
