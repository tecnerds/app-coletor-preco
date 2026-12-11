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
