import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioAlteracaoProdutoPorta } from '../service/portas/repositorios.js';
import type { AlteracaoProduto, CampoAlterado, NovaAlteracaoProduto, OrigemAlteracao } from '../service/tipos.js';

interface LinhaAlteracao {
  id: number;
  produto_id: number;
  campo: CampoAlterado;
  valor_anterior: string | null;
  valor_novo: string | null;
  origem: OrigemAlteracao;
  identificacao_id: number | null;
  usuario_id: number;
  imagem_anterior: string | null;
  nfce_chave: string | null;
  criado_em: string;
  desfeita_em: string | null;
}

export class RepositorioAlteracaoProduto implements RepositorioAlteracaoProdutoPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlListarDaIdentificacao: StatementSync;
  private readonly sqlMarcarDesfeita: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO alteracoes_produto
         (produto_id, campo, valor_anterior, valor_novo, origem, identificacao_id, usuario_id, imagem_anterior,
          nfce_chave, criado_em)
       VALUES
         (:produtoId, :campo, :valorAnterior, :valorNovo, :origem, :identificacaoId, :usuarioId, :imagemAnterior,
          :nfceChave, :criadoEm)
       RETURNING *`,
    );
    this.sqlListarDaIdentificacao = banco.prepare(
      'SELECT * FROM alteracoes_produto WHERE identificacao_id = ? ORDER BY id',
    );
    this.sqlMarcarDesfeita = banco.prepare('UPDATE alteracoes_produto SET desfeita_em = ? WHERE id = ?');
  }

  inserir(nova: NovaAlteracaoProduto): AlteracaoProduto {
    const linha = this.sqlInserir.get({
      ...nova,
      imagemAnterior: nova.imagemAnterior && JSON.stringify(nova.imagemAnterior),
      nfceChave: nova.nfceChave ?? null,
    });
    return paraAlteracao(linha as unknown as LinhaAlteracao);
  }

  listarDaIdentificacao(identificacaoId: number): AlteracaoProduto[] {
    return (this.sqlListarDaIdentificacao.all(identificacaoId) as unknown as LinhaAlteracao[]).map(paraAlteracao);
  }

  marcarDesfeita(id: number, desfeitaEm: string): void {
    this.sqlMarcarDesfeita.run(desfeitaEm, id);
  }
}

function paraAlteracao(linha: LinhaAlteracao): AlteracaoProduto {
  return {
    id: linha.id,
    produtoId: linha.produto_id,
    campo: linha.campo,
    valorAnterior: linha.valor_anterior,
    valorNovo: linha.valor_novo,
    origem: linha.origem,
    identificacaoId: linha.identificacao_id,
    usuarioId: linha.usuario_id,
    imagemAnterior: linha.imagem_anterior === null ? null : JSON.parse(linha.imagem_anterior),
    nfceChave: linha.nfce_chave,
    criadoEm: linha.criado_em,
    desfeitaEm: linha.desfeita_em,
  };
}
