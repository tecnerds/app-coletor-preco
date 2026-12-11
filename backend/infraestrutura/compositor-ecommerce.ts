import sharp from 'sharp';
import { ErroValidacao } from '../service/erros.js';
import type { CompositorEcommercePorta } from '../service/portas/identificacao.js';

const LADO = 1200;
/** O produto ocupa 85% do lado maior; o resto é margem branca. */
const OCUPACAO = 0.85;

/**
 * Foto de e-commerce a partir do recorte transparente: corta as bordas vazias, encaixa o produto no
 * centro de um quadrado branco de 1200x1200 e grava JPEG sRGB sem metadados.
 */
export class CompositorEcommerceSharp implements CompositorEcommercePorta {
  async compor(png: Uint8Array): Promise<Uint8Array> {
    let produto: Buffer;
    try {
      // Canal alfa todo zerado: o recorte não achou produto nenhum.
      const alfa = (await sharp(png).stats()).channels[3];
      if (alfa && alfa.max === 0) throw new Error('recorte vazio');
      const recortado = await sharp(png).trim().toBuffer();
      const tamanho = Math.round(LADO * OCUPACAO);
      produto = await sharp(recortado).resize(tamanho, tamanho, { fit: 'inside' }).png().toBuffer();
    } catch {
      // Recorte vazio (todo transparente) ou arquivo que não é imagem.
      throw new ErroValidacao('Não foi possível achar o produto na foto. Fotografe de novo, mais de perto.');
    }

    const jpeg = await sharp({ create: { width: LADO, height: LADO, channels: 3, background: '#ffffff' } })
      .composite([{ input: produto, gravity: 'center' }])
      .toColourspace('srgb')
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();
    return new Uint8Array(jpeg);
  }
}
