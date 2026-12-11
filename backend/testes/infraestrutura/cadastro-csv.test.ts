import { describe, expect, it } from 'vitest';
import { lerCadastroCsv, lerDadosErpCsv } from '../../infraestrutura/cadastro-csv.js';
import { ErroValidacao } from '../../service/erros.js';
import { criarContextoDeTeste } from '../auxiliares.js';

const CABECALHO =
  'id_loja;departamento;categoria;subcategoria;marca;unidade;volume;codigo_barra;nome;dt_cadastro;' +
  'dt_ultima_alteracao;vlr_produto;vlr_promocao;qtd_estoque_atual;qtd_estoque_minimo;descricao;ativo;plu;' +
  'vlr_compra;validade_proxima';

function linha(campos: {
  plu: string;
  nome: string;
  ativo: string;
  codigoBarra?: string;
  unidade?: string;
  categoria?: string;
  subcategoria?: string;
}) {
  const { plu, nome, ativo, codigoBarra = '', unidade = 'UN', categoria = 'CATEGORIA', subcategoria = 'SUB' } = campos;
  return `1;LOJA;${categoria};${subcategoria};;${unidade};1;${codigoBarra};${nome};09/04/2026 15:28;;1449;;10;;${nome};${ativo};${plu};10479;`;
}

// O ERP exporta em Windows-1252, com quebras de linha CRLF.
function csv(...linhas: string[]) {
  return Buffer.from([CABECALHO, ...linhas].join('\r\n') + '\r\n', 'latin1');
}

describe('lerCadastroCsv', () => {
  it('monta o arquivo de importação só com os produtos ativos', () => {
    const arquivo = lerCadastroCsv(
      csv(
        linha({ plu: '10', nome: 'ARROZ 5KG', ativo: 'S' }),
        linha({ plu: '11', nome: 'FEIJAO 1KG', ativo: 'N' }),
        linha({ plu: '12', nome: 'CAFE 500G', ativo: 'S', unidade: 'KG' }),
      ),
      'cadastro.csv',
    );

    expect(arquivo).toEqual({
      origem: 'cadastro.csv',
      vendas: [],
      produtos: [
        { codigo: '000010', ean: null, nome: 'ARROZ 5KG', unidade: 'UN' },
        { codigo: '000012', ean: null, nome: 'CAFE 500G', unidade: 'KG' },
      ],
    });
  });

  it('completa o PLU com zeros à esquerda até 6 dígitos, como o código do ERP', () => {
    const arquivo = lerCadastroCsv(
      csv(linha({ plu: '2482', nome: 'A', ativo: 'S' }), linha({ plu: '123456', nome: 'B', ativo: 'S' })),
      'x',
    );

    expect(arquivo.produtos.map((produto) => produto.codigo)).toEqual(['002482', '123456']);
  });

  it('mantém EAN válido e descarta o que não é EAN (notação científica do Excel, código de balança)', () => {
    const arquivo = lerCadastroCsv(
      csv(
        linha({ plu: '1', nome: 'VALIDO', ativo: 'S', codigoBarra: '7894900701517' }),
        linha({ plu: '2', nome: 'CIENTIFICO', ativo: 'S', codigoBarra: '7,89124E+12' }),
        linha({ plu: '3', nome: 'BALANCA', ativo: 'S', codigoBarra: '256' }),
      ),
      'x',
    );

    expect(arquivo.produtos.map((produto) => produto.ean)).toEqual(['7894900701517', null, null]);
  });

  it('lê os acentos do Windows-1252', () => {
    const arquivo = lerCadastroCsv(csv(linha({ plu: '1', nome: 'AÇÚCAR UNIÃO 1KG', ativo: 'S' })), 'x');

    expect(arquivo.produtos[0]?.nome).toBe('AÇÚCAR UNIÃO 1KG');
  });

  it('falha quando falta uma coluna obrigatória', () => {
    const semPlu = Buffer.from('nome;ativo;unidade;codigo_barra\r\nARROZ;S;UN;\r\n', 'latin1');

    expect(() => lerCadastroCsv(semPlu, 'x')).toThrow(ErroValidacao);
    expect(() => lerCadastroCsv(semPlu, 'x')).toThrow(/plu/);
  });

  it('gera um arquivo que a importação aceita: produtos sem EAN ligados à loja pelo código', async () => {
    const { banco, servicos } = criarContextoDeTeste();
    const usuario = await servicos.autenticacao.cadastrar({
      nome: 'Dono',
      email: 'dono@exemplo.com',
      senha: 'senha-segura-123',
    });
    const loja = servicos.lojas.criar({ nome: 'Minha loja', propria: true });
    const arquivo = lerCadastroCsv(
      csv(linha({ plu: '10', nome: 'ARROZ 5KG', ativo: 'S' }), linha({ plu: '11', nome: 'FEIJAO 1KG', ativo: 'N' })),
      'cadastro.csv',
    );

    const resultado = servicos.importacoes.importar(loja.id, arquivo, usuario.id);

    expect(resultado).toMatchObject({ produtosCriados: 1, movimentos: 0, coletas: 0 });
    expect(servicos.produtos.pesquisar('ARROZ')).toMatchObject([{ nome: 'ARROZ 5KG', ean: null, unidade: 'UN' }]);
    expect(banco.prepare('SELECT loja_id AS lojaId, codigo FROM codigos_produto_loja').all()).toEqual([
      { lojaId: loja.id, codigo: '000010' },
    ]);
  });
});

describe('lerDadosErpCsv', () => {
  it('lê categoria, subcategoria e o código de barras como o ERP gravou, só dos ativos', () => {
    const dados = lerDadosErpCsv(
      csv(
        linha({ plu: '10', nome: 'CAFE', ativo: 'S', categoria: 'MERCEARIA', subcategoria: 'CAFE', codigoBarra: '7,89608E+12' }),
        linha({ plu: '11', nome: 'INATIVO', ativo: 'N', categoria: 'MERCEARIA', subcategoria: 'CAFE' }),
        linha({ plu: '12', nome: 'SEM DADOS', ativo: 'S', categoria: '', subcategoria: '', codigoBarra: '' }),
      ),
    );

    expect(dados).toEqual([
      { codigo: '000010', categoria: 'MERCEARIA', subcategoria: 'CAFE', codigoBarrasErp: '7,89608E+12' },
      { codigo: '000012', categoria: null, subcategoria: null, codigoBarrasErp: null },
    ]);
  });

  it('falha quando falta a coluna de categoria', () => {
    const semCategoria = Buffer.from('plu;nome;ativo;unidade;codigo_barra;subcategoria\r\n1;A;S;UN;;X\r\n', 'latin1');

    expect(() => lerDadosErpCsv(semCategoria)).toThrow(/categoria/);
  });
});
