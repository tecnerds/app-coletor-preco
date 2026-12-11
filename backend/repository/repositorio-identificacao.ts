import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioIdentificacaoPorta } from '../service/portas/repositorios.js';
import type { Identificacao, NovaIdentificacao, SituacaoIdentificacao } from '../service/tipos.js';

interface LinhaIdentificacao {
  id: number;
  loja_id: number;
  usuario_id: number;
  foto_arquivo: string;
  ia_chamada: number;
  leitura: string | null;
  situacao: SituacaoIdentificacao;
  produto_id: number | null;
  imagem_ecommerce: string | null;
  ean_confirmado: string | null;
  criado_em: string;
  confirmado_em: string | null;
}

export class RepositorioIdentificacao implements RepositorioIdentificacaoPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscar: StatementSync;
  private readonly sqlGravarImagemEcommerce: StatementSync;
  private readonly sqlConfirmar: StatementSync;
  private readonly sqlMarcarDesfeita: StatementSync;
  private readonly sqlContarChamadasIaDesde: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO identificacoes (loja_id, usuario_id, foto_arquivo, ia_chamada, leitura, produto_id, criado_em)
       VALUES (:lojaId, :usuarioId, :fotoArquivo, :iaChamada, :leitura, :produtoId, :criadoEm) RETURNING *`,
    );
    this.sqlBuscar = banco.prepare('SELECT * FROM identificacoes WHERE id = ?');
    this.sqlGravarImagemEcommerce = banco.prepare('UPDATE identificacoes SET imagem_ecommerce = ? WHERE id = ?');
    this.sqlConfirmar = banco.prepare(
      `UPDATE identificacoes
       SET situacao = 'confirmada', produto_id = :produtoId, ean_confirmado = :eanConfirmado, confirmado_em = :confirmadoEm
       WHERE id = :id`,
    );
    this.sqlMarcarDesfeita = banco.prepare("UPDATE identificacoes SET situacao = 'desfeita' WHERE id = ?");
    this.sqlContarChamadasIaDesde = banco.prepare(
      'SELECT count(*) AS total FROM identificacoes WHERE ia_chamada = 1 AND criado_em > ?',
    );
  }

  inserir(nova: NovaIdentificacao): Identificacao {
    const linha = this.sqlInserir.get({
      ...nova,
      iaChamada: nova.iaChamada ? 1 : 0,
      leitura: nova.leitura && JSON.stringify(nova.leitura),
    });
    return paraIdentificacao(linha as unknown as LinhaIdentificacao);
  }

  buscar(id: number): Identificacao | undefined {
    const linha = this.sqlBuscar.get(id) as unknown as LinhaIdentificacao | undefined;
    return linha && paraIdentificacao(linha);
  }

  gravarImagemEcommerce(id: number, arquivo: string): void {
    this.sqlGravarImagemEcommerce.run(arquivo, id);
  }

  confirmar(id: number, dados: { produtoId: number; eanConfirmado: string; confirmadoEm: string }): void {
    this.sqlConfirmar.run({ id, ...dados });
  }

  marcarDesfeita(id: number): void {
    this.sqlMarcarDesfeita.run(id);
  }

  contarChamadasIaDesde(inicio: string): number {
    return (this.sqlContarChamadasIaDesde.get(inicio) as { total: number }).total;
  }
}

function paraIdentificacao(linha: LinhaIdentificacao): Identificacao {
  return {
    id: linha.id,
    lojaId: linha.loja_id,
    usuarioId: linha.usuario_id,
    fotoArquivo: linha.foto_arquivo,
    iaChamada: linha.ia_chamada === 1,
    leitura: linha.leitura === null ? null : JSON.parse(linha.leitura),
    situacao: linha.situacao,
    produtoId: linha.produto_id,
    imagemEcommerce: linha.imagem_ecommerce,
    eanConfirmado: linha.ean_confirmado,
    criadoEm: linha.criado_em,
    confirmadoEm: linha.confirmado_em,
  };
}
