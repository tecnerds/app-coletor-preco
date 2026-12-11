import { ErroNaoEncontrado } from './erros.js';
import type { RepositorioLojaPorta } from './portas/repositorios.js';
import { textoObrigatorio, textoOpcional } from './texto.js';
import type { Loja } from './tipos.js';

export class ServicoLoja {
  constructor(private readonly repositorioLoja: RepositorioLojaPorta) {}

  criar(dados: {
    nome: string;
    rede?: string | null;
    cidade?: string | null;
    endereco?: string | null;
    propria?: boolean;
  }): Loja {
    return this.repositorioLoja.inserir({
      nome: textoObrigatorio(dados.nome, 'Nome'),
      rede: textoOpcional(dados.rede),
      cidade: textoOpcional(dados.cidade),
      endereco: textoOpcional(dados.endereco),
      propria: dados.propria ?? false,
    });
  }

  listar(): Loja[] {
    return this.repositorioLoja.listar();
  }

  atualizar(id: number, campos: { propria: boolean }): Loja {
    const loja = this.repositorioLoja.atualizar(id, campos);
    if (!loja) throw new ErroNaoEncontrado('Loja não encontrada');
    return loja;
  }

  buscarPorId(id: number): Loja {
    const loja = this.repositorioLoja.buscarPorId(id);
    if (!loja) throw new ErroNaoEncontrado('Loja não encontrada');
    return loja;
  }
}
