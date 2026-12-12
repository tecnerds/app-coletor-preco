import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecortadorPhotoroom } from '../../infraestrutura/recorte-photoroom.js';
import { ErroIndisponivel, ErroValidacao } from '../../service/erros.js';
import { JPEG_DE_TESTE, PNG_DE_TESTE } from '../auxiliares.js';

const FOTO = { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' as const };

function fetchFalso(resposta: () => Response | Promise<Response>) {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const buscar = async (url: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(url), init: init ?? {} });
    return resposta();
  };
  return { chamadas, buscar: buscar as typeof fetch };
}

/** Linhas de log de aviso (JSON) emitidas durante o teste. */
function capturarAvisos(): Record<string, unknown>[] {
  const linhas: Record<string, unknown>[] = [];
  vi.spyOn(console, 'warn').mockImplementation((linha: string) => {
    linhas.push(JSON.parse(linha) as Record<string, unknown>);
  });
  return linhas;
}

describe('RecortadorPhotoroom', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('envia a foto ao Remove Background e devolve o PNG recortado', async () => {
    const { chamadas, buscar } = fetchFalso(
      () => new Response(new Uint8Array(PNG_DE_TESTE), { status: 200, headers: { 'Content-Type': 'image/png' } }),
    );

    const png = await new RecortadorPhotoroom('sandbox_chave', buscar).recortar(FOTO);

    expect(png).toEqual(PNG_DE_TESTE);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]?.url).toBe('https://sdk.photoroom.com/v1/segment');
    expect(chamadas[0]?.init.method).toBe('POST');
    expect(new Headers(chamadas[0]?.init.headers).get('x-api-key')).toBe('sandbox_chave');
    const corpo = chamadas[0]?.init.body as FormData;
    const arquivo = corpo.get('image_file') as File;
    expect(new Uint8Array(await arquivo.arrayBuffer())).toEqual(JPEG_DE_TESTE);
    expect(arquivo.type).toBe('image/jpeg');
    expect(corpo.get('format')).toBe('png');
    expect(corpo.get('crop')).toBe('true');
    expect(chamadas[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    [402, /créditos/],
    [403, /PHOTOROOM_API_KEY/],
    [401, /PHOTOROOM_API_KEY/],
    [429, /indisponível/],
    [500, /indisponível/],
  ])('resposta %i vira serviço indisponível', async (status, mensagem) => {
    capturarAvisos();
    const { buscar } = fetchFalso(() => Response.json({ detail: 'x' }, { status }));

    const recorte = new RecortadorPhotoroom('chave', buscar).recortar(FOTO);

    await expect(recorte).rejects.toThrow(ErroIndisponivel);
    await expect(new RecortadorPhotoroom('chave', buscar).recortar(FOTO)).rejects.toThrow(mensagem);
  });

  it('foto que o serviço não consegue recortar (400) é erro da foto', async () => {
    capturarAvisos();
    const { buscar } = fetchFalso(() => Response.json({ detail: 'no subject' }, { status: 400 }));

    await expect(new RecortadorPhotoroom('chave', buscar).recortar(FOTO)).rejects.toThrow(ErroValidacao);
  });

  it('falha de rede, tempo esgotado ou resposta que não é PNG viram serviço indisponível', async () => {
    capturarAvisos();
    const rede = fetchFalso(() => {
      throw new TypeError('fetch failed');
    });
    const naoPng = fetchFalso(() => new Response(new Uint8Array(JPEG_DE_TESTE), { status: 200 }));

    await expect(new RecortadorPhotoroom('chave', rede.buscar).recortar(FOTO)).rejects.toThrow(ErroIndisponivel);
    await expect(new RecortadorPhotoroom('chave', naoPng.buscar).recortar(FOTO)).rejects.toThrow(ErroIndisponivel);
  });

  // A foto cai no contorno da IA quando o Photoroom falha: o log diz por quê (créditos, chave, rede...).
  it('registra no log o motivo da falha, sem a chave', async () => {
    const avisos = capturarAvisos();
    const creditos = fetchFalso(() => Response.json({ detail: 'x' }, { status: 402 }));
    const rede = fetchFalso(() => {
      throw new TypeError('fetch failed');
    });

    await expect(new RecortadorPhotoroom('chave-secreta', creditos.buscar).recortar(FOTO)).rejects.toThrow();
    await expect(new RecortadorPhotoroom('chave-secreta', rede.buscar).recortar(FOTO)).rejects.toThrow();

    expect(avisos).toEqual([
      expect.objectContaining({ level: 'warn', event: 'recorte.photoroom_falhou', status: 402 }),
      expect.objectContaining({ level: 'warn', event: 'recorte.photoroom_falhou', status: null }),
    ]);
    expect(JSON.stringify(avisos)).not.toContain('chave-secreta');
  });
});
