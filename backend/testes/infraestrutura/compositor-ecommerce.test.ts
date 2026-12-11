import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CompositorEcommerceSharp } from '../../infraestrutura/compositor-ecommerce.js';
import { ErroValidacao } from '../../service/erros.js';
import { detectarTipoImagem } from '../../service/imagem.js';

/** PNG transparente com um retângulo vermelho fora do centro, como volta do recorte de fundo. */
async function recorteDeTeste(): Promise<Uint8Array> {
  const vermelho = await sharp({
    create: { width: 100, height: 50, channels: 4, background: { r: 220, g: 0, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width: 400, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: vermelho, left: 280, top: 20 }])
    .png()
    .toBuffer();
}

describe('CompositorEcommerceSharp', () => {
  it('centraliza o produto num quadrado branco de 1200x1200 em JPEG, ocupando 85% do lado maior', async () => {
    const jpeg = await new CompositorEcommerceSharp().compor(await recorteDeTeste());

    expect(detectarTipoImagem(jpeg)).toBe('image/jpeg');
    const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width: 1200, height: 1200, channels: 3 });
    const pixel = (x: number, y: number) => [...data.subarray((y * 1200 + x) * 3, (y * 1200 + x) * 3 + 3)];
    const branco = (x: number, y: number) => pixel(x, y).every((canal) => canal > 245);

    // Cantos e bordas brancos; o produto (vermelho) no centro.
    expect(branco(0, 0) && branco(1199, 0) && branco(0, 1199) && branco(1199, 1199)).toBe(true);
    const [r, g, b] = pixel(600, 600);
    expect(r).toBeGreaterThan(180);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);
    // 100x50 vira 1020x510: as bordas brancas ficam com 90 px dos lados e 345 px em cima e embaixo.
    expect(branco(80, 600) && !branco(100, 600)).toBe(true);
    expect(branco(600, 335) && !branco(600, 355)).toBe(true);
  });

  it('não guarda metadados (EXIF) na foto final', async () => {
    const jpeg = await new CompositorEcommerceSharp().compor(await recorteDeTeste());

    const metadados = await sharp(jpeg).metadata();
    expect(metadados.exif).toBeUndefined();
    expect(metadados.space).toBe('srgb');
  });

  it('recusa recorte sem produto (todo transparente) ou que não é imagem', async () => {
    const vazio = await sharp({
      create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    await expect(new CompositorEcommerceSharp().compor(vazio)).rejects.toThrow(ErroValidacao);
    await expect(new CompositorEcommerceSharp().compor(new Uint8Array([1, 2, 3]))).rejects.toThrow(ErroValidacao);
  });
});
