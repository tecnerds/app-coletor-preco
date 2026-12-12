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
  });

  it('sem PHOTOROOM_API_KEY, a foto de e-commerce sai só pelo contorno da IA', () => {
    expect(lerConfiguracao({ PORTA: '3000' }).chavePhotoroom).toBeNull();
    expect(lerConfiguracao({ PORTA: '3000', PHOTOROOM_API_KEY: '  ' }).chavePhotoroom).toBeNull();
  });

  it('lê a chave do Photoroom e avisa no log quando é sandbox (foto com marca-d’água)', () => {
    const avisos: string[] = [];
    const espiao = vi.spyOn(console, 'warn').mockImplementation((linha: string) => {
      avisos.push(linha);
    });
    try {
      expect(lerConfiguracao({ PORTA: '3000', SEGREDO_JWT: 'x', PHOTOROOM_API_KEY: 'chave-paga' }).chavePhotoroom).toBe(
        'chave-paga',
      );
      expect(avisos).toEqual([]);

      const sandbox = lerConfiguracao({ PORTA: '3000', SEGREDO_JWT: 'x', PHOTOROOM_API_KEY: ' sandbox_abc ' });

      expect(sandbox.chavePhotoroom).toBe('sandbox_abc');
      expect(avisos).toHaveLength(1);
      expect(JSON.parse(avisos[0] ?? '{}')).toMatchObject({ level: 'warn', event: 'config.photoroom_sandbox' });
      expect(avisos[0]).not.toContain('sandbox_abc');
    } finally {
      espiao.mockRestore();
    }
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
