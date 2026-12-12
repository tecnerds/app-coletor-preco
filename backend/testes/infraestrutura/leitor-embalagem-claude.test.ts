import Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  LeitorEmbalagemClaude,
  tamanhoParaIa,
  type ParametrosLeitura,
  type RespostaLeitura,
} from '../../infraestrutura/leitor-embalagem-claude.js';
import { ErroIndisponivel, ErroValidacao } from '../../service/erros.js';
import type { ArquivoImagem } from '../../service/portas/imagens.js';
import type { Ponto } from '../../service/tipos.js';
import { leitura } from '../auxiliares.js';

const CATEGORIAS = [
  { categoria: 'BEBIDAS', subcategoria: 'REFRIGERANTE' },
  { categoria: 'MERCEARIA', subcategoria: 'CAFE' },
];
const SEM_PRODUTO_ESPERADO = { categorias: CATEGORIAS, produtoEsperado: null };

/** Foto JPEG de verdade, com a orientação EXIF que o celular grava. */
async function foto(largura: number, altura: number, orientacao?: number): Promise<ArquivoImagem> {
  let imagem = sharp({ create: { width: largura, height: altura, channels: 3, background: '#996633' } }).jpeg();
  if (orientacao) imagem = imagem.withMetadata({ orientation: orientacao });
  return { conteudo: new Uint8Array(await imagem.toBuffer()), tipo: 'image/jpeg' };
}

/** A imagem que foi mandada à IA, já decodificada. */
async function imagemEnviada(parametros: ParametrosLeitura | undefined) {
  const [mensagem] = parametros?.messages ?? [];
  const [bloco] = (mensagem?.content ?? []) as { type: string; source: { media_type: string; data: string } }[];
  const { width, height } = await sharp(Buffer.from(bloco?.source.data ?? '', 'base64')).metadata();
  return { largura: width, altura: height, tipo: bloco?.source.media_type };
}

/** Cliente falso da API: guarda os parâmetros de cada chamada e devolve a resposta configurada. */
function clienteFalso(resposta: (parametros: ParametrosLeitura) => RespostaLeitura | Promise<RespostaLeitura>) {
  const chamadas: ParametrosLeitura[] = [];
  const analisar = async (parametros: ParametrosLeitura) => {
    chamadas.push(parametros);
    return resposta(parametros);
  };
  return { chamadas, analisar };
}

const lida = leitura({ nome: 'REFRIG COCA COLA 2L', marca: 'COCA-COLA', termosBusca: ['COCA COLA 2L'] });
let FOTO: ArquivoImagem;

beforeAll(async () => {
  FOTO = await foto(300, 400);
});

describe('LeitorEmbalagemClaude', () => {
  it('manda a foto ao Claude Opus 5.5 com saída estruturada e devolve a leitura', async () => {
    const { chamadas, analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));

    const resultado = await new LeitorEmbalagemClaude('claude-opus-5-5', analisar).ler(FOTO, SEM_PRODUTO_ESPERADO);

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
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: expect.any(String) } },
          { type: 'text', text: expect.stringMatching(/não há produto esperado/i) },
        ],
      },
    ]);
    // O tamanho vai na mensagem: a IA marca o contorno em pixels desta imagem.
    expect(JSON.stringify(parametros?.messages)).toContain('300x400');
    expect(await imagemEnviada(parametros)).toEqual({ largura: 300, altura: 400, tipo: 'image/jpeg' });
  });

  it('o prompt de sistema tem o padrão e as listas do ERP, vai para o cache e não muda entre chamadas', async () => {
    const { chamadas, analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));
    const leitor = new LeitorEmbalagemClaude('claude-opus-5-5', analisar);

    await leitor.ler(FOTO, SEM_PRODUTO_ESPERADO);
    await leitor.ler(await foto(640, 480), { categorias: CATEGORIAS, produtoEsperado: 'CAFE PILAO 500G' });

    const [primeira, segunda] = chamadas;
    expect(primeira?.system).toEqual(segunda?.system);
    const [sistema] = primeira?.system as { type: 'text'; text: string; cache_control?: unknown }[];
    expect(sistema?.cache_control).toEqual({ type: 'ephemeral' });
    expect(sistema?.text).toContain('BEBIDAS > REFRIGERANTE');
    expect(sistema?.text).toContain('MERCEARIA > CAFE');
    expect(sistema?.text).toMatch(/60 caracteres/);
    expect(sistema?.text).toMatch(/contorno/i);
    // Contorno impreciso corta o produto na foto de e-commerce: pontos na borda externa, um em cada canto e,
    // na dúvida, para fora (um fio de fundo junto da borda incomoda menos que um canto cortado).
    expect(sistema?.text).toMatch(/borda externa/);
    expect(sistema?.text).toMatch(/um ponto em cada canto/);
    expect(sistema?.text).toMatch(/na dúvida, coloque o ponto um pouco para fora/i);
    // O produto esperado e o tamanho da foto mudam a cada foto: vão na mensagem, depois do trecho em cache.
    expect(sistema?.text).not.toContain('CAFE PILAO 500G');
    expect(JSON.stringify(segunda?.messages)).toContain('CAFE PILAO 500G');
    expect(JSON.stringify(segunda?.messages)).toContain('640x480');
  });

  it('a foto do celular é endireitada (EXIF) antes de ir para a IA', async () => {
    const { chamadas, analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));

    // Orientação 6: gravada deitada (400x300), aparece em pé (300x400).
    await new LeitorEmbalagemClaude('m', analisar).ler(await foto(400, 300, 6), SEM_PRODUTO_ESPERADO);

    expect(await imagemEnviada(chamadas[0])).toMatchObject({ largura: 300, altura: 400 });
    expect(JSON.stringify(chamadas[0]?.messages)).toContain('300x400');
  });

  it('foto grande demais é reduzida antes do envio, e o contorno volta para a escala da foto', async () => {
    const { chamadas, analisar } = clienteFalso(async (parametros) => {
      const { largura = 0, altura = 0 } = await imagemEnviada(parametros);
      const contorno: Ponto[] = [
        { x: 0, y: 0 },
        { x: largura, y: 0 },
        { x: largura, y: altura },
        { x: 0, y: altura },
      ];
      return { stop_reason: 'end_turn', parsed_output: { ...lida, contorno } };
    });

    const resultado = await new LeitorEmbalagemClaude('claude-opus-5-5', analisar).ler(
      await foto(4000, 3000),
      SEM_PRODUTO_ESPERADO,
    );

    const enviada = await imagemEnviada(chamadas[0]);
    expect(enviada).toMatchObject(tamanhoParaIa(4000, 3000));
    expect(enviada.largura).toBeLessThan(4000);
    expect(resultado.contorno).toEqual([
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 4000, y: 3000 },
      { x: 0, y: 3000 },
    ]);
  });

  it('os limites de imagem seguem o modelo: anterior ao 4.7 recebe a foto já reduzida aos limites dele', async () => {
    const opus = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));
    const haiku = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));
    const fotoDoApp = await foto(1200, 1600);

    await new LeitorEmbalagemClaude('claude-opus-5-5', opus.analisar).ler(fotoDoApp, SEM_PRODUTO_ESPERADO);
    await new LeitorEmbalagemClaude('claude-haiku-4-5', haiku.analisar).ler(fotoDoApp, SEM_PRODUTO_ESPERADO);

    expect(await imagemEnviada(opus.chamadas[0])).toMatchObject({ largura: 1200, altura: 1600 });
    expect(await imagemEnviada(haiku.chamadas[0])).toMatchObject(tamanhoParaIa(1200, 1600, 1568, 1568));
  });

  it('contorno que não serve (menos de 3 pontos) vira null: a foto inteira é usada', async () => {
    const contorno = [
      { x: 1, y: 1 },
      { x: 200, y: 300 },
    ];
    const { analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: { ...lida, contorno } }));

    const resultado = await new LeitorEmbalagemClaude('m', analisar).ler(FOTO, SEM_PRODUTO_ESPERADO);

    expect(resultado.contorno).toBeNull();
  });

  it('foto que não abre é recusada sem chamar a IA', async () => {
    const { chamadas, analisar } = clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: lida }));
    const quebrada = { conteudo: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), tipo: 'image/jpeg' as const };

    await expect(new LeitorEmbalagemClaude('m', analisar).ler(quebrada, SEM_PRODUTO_ESPERADO)).rejects.toThrow(
      ErroValidacao,
    );
    expect(chamadas).toHaveLength(0);
  });

  it('recusa da IA ou leitura que não segue o formato viram IA indisponível', async () => {
    const recusa = clienteFalso(() => ({ stop_reason: 'refusal', parsed_output: null }));
    const semLeitura = clienteFalso(() => ({ stop_reason: 'max_tokens', parsed_output: null }));

    await expect(new LeitorEmbalagemClaude('m', recusa.analisar).ler(FOTO, SEM_PRODUTO_ESPERADO)).rejects.toThrow(
      ErroIndisponivel,
    );
    await expect(new LeitorEmbalagemClaude('m', semLeitura.analisar).ler(FOTO, SEM_PRODUTO_ESPERADO)).rejects.toThrow(
      ErroIndisponivel,
    );
  });

  it('erros da API (sem credencial, limite, rede) viram IA indisponível; erro de programação não', async () => {
    const semRede = clienteFalso(() => {
      throw new Anthropic.APIConnectionError({ message: 'Connection error.' });
    });
    const bug = clienteFalso(() => {
      throw new TypeError('bug');
    });

    await expect(new LeitorEmbalagemClaude('m', semRede.analisar).ler(FOTO, SEM_PRODUTO_ESPERADO)).rejects.toThrow(
      ErroIndisponivel,
    );
    await expect(new LeitorEmbalagemClaude('m', bug.analisar).ler(FOTO, SEM_PRODUTO_ESPERADO)).rejects.toThrow(
      TypeError,
    );
  });
});

describe('tamanhoParaIa', () => {
  it('segue a regra de redimensionamento da API (exemplos da documentação, nível padrão)', () => {
    expect(tamanhoParaIa(1920, 1080, 1568, 1568)).toEqual({ largura: 1456, altura: 819 });
    expect(tamanhoParaIa(1075, 1520, 1568, 1568)).toEqual({ largura: 924, altura: 1307 });
  });

  it('no nível de alta resolução (Opus 5.5), a foto do app (até 1600 px) vai do tamanho que está', () => {
    expect(tamanhoParaIa(1200, 1600)).toEqual({ largura: 1200, altura: 1600 });
  });

  it('foto acima do limite fica dentro de 2576 px e 4784 tokens visuais, na mesma proporção', () => {
    const { largura, altura } = tamanhoParaIa(4000, 3000);

    expect(Math.max(Math.ceil(largura / 28), Math.ceil(altura / 28)) * 28).toBeLessThanOrEqual(2576);
    expect(Math.ceil(largura / 28) * Math.ceil(altura / 28)).toBeLessThanOrEqual(4784);
    expect(largura / altura).toBeCloseTo(4 / 3, 2);
  });
});
