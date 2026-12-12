import { describe, expect, it } from 'vitest';
import { criarContextoDeTeste } from '../auxiliares.js';

describe('importação de vendas: preço da loja', () => {
  it('a coleta do último preço fica marcada como vinda da importação; a da gôndola, como manual', async () => {
    const { servicos, banco } = criarContextoDeTeste();
    const usuario = await servicos.autenticacao.cadastrar({
      nome: 'Dono',
      email: 'dono@exemplo.com',
      senha: 'senha-segura-123',
    });
    const loja = servicos.lojas.criar({ nome: 'Própria', propria: true });
    servicos.importacoes.importar(
      loja.id,
      {
        produtos: [{ codigo: '000001', ean: null, nome: 'PAO FRANCES KG' }],
        vendas: [
          {
            codigoProduto: '000001',
            numeroNota: 10,
            data: '2026-11-01T09:00:00-03:00',
            quantidade: '0.500',
            precoUnitario: '16.50',
            valorTotal: '8.25',
          },
        ],
      },
      usuario.id,
    );
    const { id: produtoId } = banco.prepare('SELECT produto_id AS id FROM codigos_produto_loja').get() as { id: number };
    servicos.coletas.registrar(
      { produtoId, lojaId: loja.id, preco: '16.90', coletadoEm: '2026-11-02T10:00:00-03:00' },
      usuario.id,
    );

    expect(banco.prepare('SELECT preco_centavos, origem FROM coletas_preco ORDER BY coletado_em').all()).toEqual([
      { preco_centavos: 1650, origem: 'importacao' },
      { preco_centavos: 1690, origem: 'manual' },
    ]);
  });
});
