import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { lerConfiguracao } from '../../infraestrutura/configuracao.js';

describe('lerConfiguracao', () => {
  it('retorna a PORTA do ambiente como número no campo porta', () => {
    const configuracao = lerConfiguracao({ PORTA: '3000' });

    expect(configuracao.porta).toBe(3000);
  });

  it('guarda as imagens em dados/imagens e busca até 30 por dia, por padrão', () => {
    const configuracao = lerConfiguracao({ PORTA: '3000' });

    expect(configuracao.pastaImagens).toBe('dados/imagens');
    expect(configuracao.limiteDiarioImagens).toBe(30);
  });

  it('lê a pasta e o limite diário de imagens do ambiente; limite 0 desliga a busca', () => {
    expect(lerConfiguracao({ PORTA: '3000', PASTA_IMAGENS: '/srv/imagens' }).pastaImagens).toBe('/srv/imagens');
    expect(lerConfiguracao({ PORTA: '3000', IMAGENS_LIMITE_DIARIO: '10' }).limiteDiarioImagens).toBe(10);
    expect(lerConfiguracao({ PORTA: '3000', IMAGENS_LIMITE_DIARIO: '0' }).limiteDiarioImagens).toBe(0);
  });

  it('recusa limite diário de imagens inválido', () => {
    expect(() => lerConfiguracao({ PORTA: '3000', IMAGENS_LIMITE_DIARIO: 'muito' })).toThrow(/IMAGENS_LIMITE_DIARIO/);
    expect(() => lerConfiguracao({ PORTA: '3000', IMAGENS_LIMITE_DIARIO: '-1' })).toThrow(/IMAGENS_LIMITE_DIARIO/);
  });

  it('identificação pela foto: Claude Opus 5.5, até 300 chamadas por dia e fotos originais à parte', () => {
    const configuracao = lerConfiguracao({ PORTA: '3000' });

    expect(configuracao).toMatchObject({
      modeloIa: 'claude-opus-5-5',
      limiteDiarioIa: 300,
      pastaFotosIdentificacao: 'dados/fotos-identificacao',
    });
    // Sem serviço de recorte pago: a foto de e-commerce sai da própria foto, tratada no servidor.
    expect(configuracao).not.toHaveProperty('chavePhotoroom');
  });

  it('lê do ambiente o modelo, o limite da IA e a pasta das fotos', () => {
    const configuracao = lerConfiguracao({
      PORTA: '3000',
      MODELO_IA: 'claude-sonnet-5-5',
      IA_LIMITE_DIARIO: '0',
      PASTA_FOTOS_IDENTIFICACAO: '/srv/fotos',
    });

    expect(configuracao).toMatchObject({
      modeloIa: 'claude-sonnet-5-5',
      limiteDiarioIa: 0,
      pastaFotosIdentificacao: '/srv/fotos',
    });
    expect(() => lerConfiguracao({ PORTA: '3000', IA_LIMITE_DIARIO: '1,5' })).toThrow(/IA_LIMITE_DIARIO/);
  });

  it('pode ser importado sem arquivo .env no diretório atual', async () => {
    const pastaOriginal = process.cwd();
    const pastaSemEnv = mkdtempSync(join(tmpdir(), 'sem-env-'));
    process.chdir(pastaSemEnv);
    try {
      vi.resetModules();
      await expect(import('../../infraestrutura/configuracao.js')).resolves.toHaveProperty('lerConfiguracao');
    } finally {
      process.chdir(pastaOriginal);
      rmSync(pastaSemEnv, { recursive: true, force: true });
    }
  });
});
