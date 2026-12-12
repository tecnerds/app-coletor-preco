import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CompositorEcommerceSharp } from '../../infraestrutura/compositor-ecommerce.js';
import { ErroValidacao } from '../../service/erros.js';
import { detectarTipoImagem } from '../../service/imagem.js';
import type { ArquivoImagem } from '../../service/portas/imagens.js';

type Rgb = [number, number, number];

/** Foto de 800x600 tirada no celular: fundo escuro e o "produto", um quadrado vermelho de 400x400 em (200,100). */
async function fotoDeTeste(orientacao?: number): Promise<ArquivoImagem> {
  const produto = await sharp({ create: { width: 400, height: 400, channels: 3, background: { r: 220, g: 0, b: 0 } } })
    .png()
    .toBuffer();
  let foto = sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 40, g: 40, b: 40 } } })
    .composite([{ input: produto, left: 200, top: 100 }])
    .jpeg({ quality: 95 });
  if (orientacao) foto = foto.withMetadata({ orientation: orientacao });
  return { conteudo: new Uint8Array(await foto.toBuffer()), tipo: 'image/jpeg' };
}

async function lerPixels(jpeg: Uint8Array) {
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width: 1200, height: 1200, channels: 3 });
  return (x: number, y: number) => [...data.subarray((y * 1200 + x) * 3, (y * 1200 + x) * 3 + 3)] as Rgb;
}
const branco = ([r, g, b]: Rgb) => r > 240 && g > 240 && b > 240;
const vermelho = ([r, g, b]: Rgb) => r > 150 && g < 90 && b < 90;
const escuro = ([r, g, b]: Rgb) => r < 110 && g < 110 && b < 110;

// Metade de cima e da esquerda do quadrado vermelho: o resto do quadrado está fora do contorno.
const TRIANGULO = [
  { x: 200, y: 100 },
  { x: 600, y: 100 },
  { x: 200, y: 500 },
];

describe('CompositorEcommerceSharp', () => {
  it('pinta de branco o que está fora do contorno e centraliza o produto num quadrado 1200x1200', async () => {
    const jpeg = await new CompositorEcommerceSharp().compor(await fotoDeTeste(), TRIANGULO);

    expect(detectarTipoImagem(jpeg)).toBe('image/jpeg');
    const pixel = await lerPixels(jpeg);
    expect([pixel(0, 0), pixel(1199, 0), pixel(0, 1199), pixel(1199, 1199)].every(branco)).toBe(true);
    // O quadrado (400 px + uma folga pequena) ocupa 85% do lado: 1020 px a partir de x = y = 90.
    expect(vermelho(pixel(250, 250))).toBe(true);
    // Canto de baixo e da direita do quadrado: vermelho na foto, mas fora do contorno.
    expect(branco(pixel(950, 950))).toBe(true);
  });

  it('sem contorno (IA desligada), encaixa a foto inteira no quadrado branco', async () => {
    const pixel = await lerPixels(await new CompositorEcommerceSharp().compor(await fotoDeTeste(), null));

    // 800x600 vira 1020x765: 217 px brancos em cima e embaixo.
    expect(branco(pixel(600, 150))).toBe(true);
    expect(vermelho(pixel(600, 600))).toBe(true);
    // O fundo escuro da foto continua lá.
    expect(escuro(pixel(120, 600))).toBe(true);
  });

  it('contorno inválido também usa a foto inteira', async () => {
    const pixel = await lerPixels(await new CompositorEcommerceSharp().compor(await fotoDeTeste(), TRIANGULO.slice(0, 2)));

    expect(escuro(pixel(120, 600))).toBe(true);
  });

  it('respeita a orientação da foto do celular (EXIF)', async () => {
    // Orientação 6: a foto de 800x600 aparece em pé, com 600x800.
    const pixel = await lerPixels(await new CompositorEcommerceSharp().compor(await fotoDeTeste(6), null));

    // Em pé, 600x800 vira 765x1020: 217 px brancos dos lados.
    expect(branco(pixel(150, 600))).toBe(true);
    expect(escuro(pixel(600, 120))).toBe(true);
  });

  it('não guarda metadados (EXIF) e grava em sRGB', async () => {
    const jpeg = await new CompositorEcommerceSharp().compor(await fotoDeTeste(6), TRIANGULO);

    const metadados = await sharp(jpeg).metadata();
    expect(metadados.exif).toBeUndefined();
    expect(metadados.orientation).toBeUndefined();
    expect(metadados.space).toBe('srgb');
  });

  it('recusa o que não é imagem', async () => {
    const quebrada = { conteudo: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), tipo: 'image/jpeg' as const };

    await expect(new CompositorEcommerceSharp().compor(quebrada, null)).rejects.toThrow(ErroValidacao);
  });
});

/** PNG transparente com um retângulo vermelho fora do centro, como volta do recorte de fundo (Photoroom). */
async function recorteDeTeste(): Promise<Uint8Array> {
  const retangulo = await sharp({
    create: { width: 100, height: 50, channels: 4, background: { r: 220, g: 0, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const png = await sharp({
    create: { width: 400, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: retangulo, left: 280, top: 20 }])
    .png()
    .toBuffer();
  return new Uint8Array(png);
}

describe('CompositorEcommerceSharp.comporRecorte (fundo já removido pelo Photoroom)', () => {
  it('centraliza o produto num quadrado branco de 1200x1200 em JPEG, ocupando 85% do lado maior', async () => {
    const jpeg = await new CompositorEcommerceSharp().comporRecorte(await recorteDeTeste());

    expect(detectarTipoImagem(jpeg)).toBe('image/jpeg');
    const pixel = await lerPixels(jpeg);
    expect([pixel(0, 0), pixel(1199, 0), pixel(0, 1199), pixel(1199, 1199)].every(branco)).toBe(true);
    expect(vermelho(pixel(600, 600))).toBe(true);
    // 100x50 vira 1020x510: 90 px brancos dos lados e 345 px em cima e embaixo.
    expect(branco(pixel(80, 600)) && !branco(pixel(100, 600))).toBe(true);
    expect(branco(pixel(600, 335)) && !branco(pixel(600, 355))).toBe(true);
  });

  it('não guarda metadados (EXIF) e grava em sRGB', async () => {
    const metadados = await sharp(await new CompositorEcommerceSharp().comporRecorte(await recorteDeTeste())).metadata();

    expect(metadados.exif).toBeUndefined();
    expect(metadados.space).toBe('srgb');
  });

  it('recusa recorte sem produto (todo transparente) ou que não é imagem', async () => {
    const vazio = await sharp({
      create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    await expect(new CompositorEcommerceSharp().comporRecorte(new Uint8Array(vazio))).rejects.toThrow(ErroValidacao);
    await expect(new CompositorEcommerceSharp().comporRecorte(new Uint8Array([1, 2, 3]))).rejects.toThrow(ErroValidacao);
  });
});
