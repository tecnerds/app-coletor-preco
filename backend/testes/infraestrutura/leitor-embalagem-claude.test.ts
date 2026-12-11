import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import {
  LeitorEmbalagemClaude,
  type ParametrosLeitura,
  type RespostaLeitura,
} from '../../infraestrutura/leitor-embalagem-claude.js';
import { ErroIndisponivel } from '../../service/erros.js';
import { JPEG_DE_TESTE, leitura } from '../auxiliares.js';

const FOTO = { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' as const };
const CATEGORIAS = [
  { categoria: 'BEBIDAS', subcategoria: 'REFRIGERANTE' },
  { categoria: 'MERCEARIA', subcategoria: 'CAFE' },
];

/** Cliente falso da API: guarda os parâmetros de cada chamada e devolve a resposta configurada. */
function clienteFalso(resposta: () => RespostaLeitura | Promise<RespostaLeitura>) {
  const chamadas: ParametrosLeitura[] = [];
  const analisar = async (parametros: ParametrosLeitura) => {
    chamadas.push(parametros);
    return resposta();
  };
  return { chamadas, analisar };
}

const lida = leitura({ nome: 'REFRIG COCA COLA 2L', marca: 'COCA-COLA', termosBusca: ['COCA COLA 2L'] });

describe('LeitorEmbalagemClaude', () => {
  it('manda a foto ao Claude Opus 5.5 com saída estruturada e devolve a leitura', async () => {
    const { chamadas, analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));

    const resultado = await new LeitorEmbalagemClaude('claude-opus-5-5', analisar).ler(FOTO, {
      categorias: CATEGORIAS,
      produtoEsperado: null,
    });

    expect(resultado).toEqual(lida);
    const [parametros] = chamadas;
    expect(parametros).toMatchObject({
      model: 'claude-opus-5-5',
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: expect.anything() },
    });
    expect(parametros?.messages).toEqual([
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(JPEG_DE_TESTE).toString('base64') },
          },
          { type: 'text', text: expect.stringMatching(/não há produto esperado/i) },
        ],
      },
    ]);
  });

  it('o prompt de sistema tem o padrão e as listas do ERP, vai para o cache e não muda entre chamadas', async () => {
    const { chamadas, analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));
    const leitor = new LeitorEmbalagemClaude('claude-opus-5-5', analisar);

    await leitor.ler(FOTO, { categorias: CATEGORIAS, produtoEsperado: null });
    await leitor.ler(FOTO, { categorias: CATEGORIAS, produtoEsperado: 'CAFE PILAO 500G' });

    const [primeira, segunda] = chamadas;
    expect(primeira?.system).toEqual(segunda?.system);
    const [sistema] = primeira?.system as { type: 'text'; text: string; cache_control?: unknown }[];
    expect(sistema?.cache_control).toEqual({ type: 'ephemeral' });
    expect(sistema?.text).toContain('BEBIDAS > REFRIGERANTE');
    expect(sistema?.text).toContain('MERCEARIA > CAFE');
    expect(sistema?.text).toMatch(/60 caracteres/);
    // O produto esperado muda a cada foto: vai na mensagem, depois do trecho em cache.
    expect(sistema?.text).not.toContain('CAFE PILAO 500G');
    expect(JSON.stringify(segunda?.messages)).toContain('CAFE PILAO 500G');
  });

  it('recusa da IA ou leitura que não segue o formato viram IA indisponível', async () => {
    const recusa = clienteFalso(() => ({ stop_reason: 'refusal', parsed_output: null }));
    const semLeitura = clienteFalso(() => ({ stop_reason: 'max_tokens', parsed_output: null }));
    const contexto = { categorias: CATEGORIAS, produtoEsperado: null };

    await expect(new LeitorEmbalagemClaude('m', recusa.analisar).ler(FOTO, contexto)).rejects.toThrow(ErroIndisponivel);
    await expect(new LeitorEmbalagemClaude('m', semLeitura.analisar).ler(FOTO, contexto)).rejects.toThrow(
      ErroIndisponivel,
    );
  });

  it('erros da API (sem credencial, limite, rede) viram IA indisponível; erro de programação não', async () => {
    const contexto = { categorias: CATEGORIAS, produtoEsperado: null };
    const semRede = clienteFalso(() => {
      throw new Anthropic.APIConnectionError({ message: 'Connection error.' });
    });
    const bug = clienteFalso(() => {
      throw new TypeError('bug');
    });

    await expect(new LeitorEmbalagemClaude('m', semRede.analisar).ler(FOTO, contexto)).rejects.toThrow(ErroIndisponivel);
    await expect(new LeitorEmbalagemClaude('m', bug.analisar).ler(FOTO, contexto)).rejects.toThrow(TypeError);
  });
});
