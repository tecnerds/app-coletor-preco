import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioImagemProdutoPorta } from '../service/portas/repositorios.js';
import type { ImagemProduto, NovaImagemProduto, ResultadoBuscaImagem, TentativaImagem } from '../service/tipos.js';

interface LinhaImagem {
  produto_id: number;
  arquivo: string;
  origem: ImagemProduto['origem'];
  enviado_por: number | null;
  ecommerce: number;
  arquivo_original: string | null;
  criado_em: string;
}

interface LinhaTentativa {
  produto_id: number;
  resultado: ResultadoBuscaImagem;
  buscado_em: string;
}

export class RepositorioImagemProduto implements RepositorioImagemProdutoPorta {
  private readonly sqlBuscar: StatementSync;
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarTentativa: StatementSync;
  private readonly sqlRegistrarTentativa: StatementSync;
  private readonly sqlContarTentativasDesde: StatementSync;
  private readonly sqlSubstituir: StatementSync;
  private readonly sqlRemover: StatementSync;

  constructor(banco: Banco) {
    this.sqlBuscar = banco.prepare('SELECT * FROM imagens_produto WHERE produto_id = ?');
    this.sqlInserir = banco.prepare(
      `INSERT INTO imagens_produto (produto_id, arquivo, origem, enviado_por, ecommerce, arquivo_original)
       VALUES (:produtoId, :arquivo, :origem, :enviadoPor, :ecommerce, :arquivoOriginal) RETURNING *`,
    );
    this.sqlSubstituir = banco.prepare(
      `INSERT INTO imagens_produto (produto_id, arquivo, origem, enviado_por, ecommerce, arquivo_original, criado_em)
       VALUES (:produtoId, :arquivo, :origem, :enviadoPor, :ecommerce, :arquivoOriginal, :criadoEm)
       ON CONFLICT (produto_id) DO UPDATE SET
         arquivo = excluded.arquivo, origem = excluded.origem, enviado_por = excluded.enviado_por,
         ecommerce = excluded.ecommerce, arquivo_original = excluded.arquivo_original, criado_em = excluded.criado_em`,
    );
    this.sqlRemover = banco.prepare('DELETE FROM imagens_produto WHERE produto_id = ?');
    this.sqlBuscarTentativa = banco.prepare('SELECT * FROM buscas_imagem WHERE produto_id = ?');
    this.sqlRegistrarTentativa = banco.prepare(
      `INSERT INTO buscas_imagem (produto_id, resultado, buscado_em) VALUES (:produtoId, :resultado, :buscadoEm)
       ON CONFLICT (produto_id) DO UPDATE SET resultado = excluded.resultado, buscado_em = excluded.buscado_em`,
    );
    this.sqlContarTentativasDesde = banco.prepare('SELECT count(*) AS total FROM buscas_imagem WHERE buscado_em > ?');
  }

  buscar(produtoId: number): ImagemProduto | undefined {
    const linha = this.sqlBuscar.get(produtoId) as unknown as LinhaImagem | undefined;
    return linha && paraImagem(linha);
  }

  inserir(nova: NovaImagemProduto): ImagemProduto {
    return paraImagem(this.sqlInserir.get({ ...nova, ecommerce: nova.ecommerce ? 1 : 0 }) as unknown as LinhaImagem);
  }

  substituir(imagem: ImagemProduto): void {
    this.sqlSubstituir.run({ ...imagem, ecommerce: imagem.ecommerce ? 1 : 0 });
  }

  remover(produtoId: number): void {
    this.sqlRemover.run(produtoId);
  }

  buscarTentativa(produtoId: number): TentativaImagem | undefined {
    const linha = this.sqlBuscarTentativa.get(produtoId) as unknown as LinhaTentativa | undefined;
    return linha && { produtoId: linha.produto_id, resultado: linha.resultado, buscadoEm: linha.buscado_em };
  }

  registrarTentativa(tentativa: TentativaImagem): void {
    this.sqlRegistrarTentativa.run({ ...tentativa });
  }

  contarTentativasDesde(inicio: string): number {
    return (this.sqlContarTentativasDesde.get(inicio) as { total: number }).total;
  }
}

function paraImagem(linha: LinhaImagem): ImagemProduto {
  return {
    produtoId: linha.produto_id,
    arquivo: linha.arquivo,
    origem: linha.origem,
    enviadoPor: linha.enviado_por,
    ecommerce: linha.ecommerce === 1,
    arquivoOriginal: linha.arquivo_original,
    criadoEm: linha.criado_em,
  };
}
