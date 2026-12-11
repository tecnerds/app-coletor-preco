import { describe, expect, it } from 'vitest';
import { detectarTipoImagem, ehNomeArquivoImagem, novoNomeArquivoImagem, tipoPeloNome } from '../../service/imagem.js';

const bytes = (...valores: number[]) => new Uint8Array(valores);
const texto = (valor: string) => new TextEncoder().encode(valor);

describe('detectarTipoImagem', () => {
  it('reconhece JPEG, PNG e WebP pela assinatura do arquivo', () => {
    expect(detectarTipoImagem(bytes(0xff, 0xd8, 0xff, 0xe1, 0x00))).toBe('image/jpeg');
    expect(detectarTipoImagem(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00))).toBe('image/png');
    expect(detectarTipoImagem(texto('RIFF\x24\x00\x00\x00WEBPVP8 '))).toBe('image/webp');
  });

  it('devolve null para o que não é imagem aceita', () => {
    expect(detectarTipoImagem(new Uint8Array(0))).toBeNull();
    expect(detectarTipoImagem(bytes(0xff, 0xd8))).toBeNull();
    expect(detectarTipoImagem(texto('<html></html>'))).toBeNull();
    expect(detectarTipoImagem(texto('GIF89a......'))).toBeNull();
    expect(detectarTipoImagem(texto('RIFF\x24\x00\x00\x00WAVEfmt '))).toBeNull();
  });
});

describe('nome do arquivo de imagem', () => {
  it('é aleatório, com a extensão do tipo', () => {
    const jpeg = novoNomeArquivoImagem('image/jpeg');

    expect(jpeg).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/);
    expect(novoNomeArquivoImagem('image/jpeg')).not.toBe(jpeg);
    expect(novoNomeArquivoImagem('image/png').endsWith('.png')).toBe(true);
    expect(novoNomeArquivoImagem('image/webp').endsWith('.webp')).toBe(true);
  });

  it('só aceita nomes no formato gerado e devolve o tipo pela extensão', () => {
    const nome = novoNomeArquivoImagem('image/webp');

    expect(ehNomeArquivoImagem(nome)).toBe(true);
    expect(tipoPeloNome(nome)).toBe('image/webp');
    expect(ehNomeArquivoImagem('../../package.json')).toBe(false);
    expect(ehNomeArquivoImagem('foto.jpg')).toBe(false);
    expect(ehNomeArquivoImagem(`${nome}.exe`)).toBe(false);
  });
});
