import sharp from 'sharp';
import { limitesDoContorno, prepararContorno } from '../service/contorno.js';
import { ErroValidacao } from '../service/erros.js';
import type { CompositorEcommercePorta } from '../service/portas/identificacao.js';
import type { ArquivoImagem } from '../service/portas/imagens.js';
import type { Ponto } from '../service/tipos.js';

const LADO = 1200;
/** O produto ocupa 85% do lado maior; o resto é margem branca. */
const OCUPACAO = 0.85;
/**
 * A máscara cresce 0,3% do lado maior da foto: se o contorno ficou um pouco para dentro, a borda do produto
 * não some. Mais que isso deixa uma faixa do fundo original em volta da embalagem.
 */
const FOLGA = 0.003;
/** A borda da máscara é suavizada (0,2% do lado maior) para não ficar serrilhada. */
const SUAVIZACAO = 0.002;

interface Regiao {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Foto de e-commerce: o produto no centro de um quadrado branco de 1200x1200, em JPEG sRGB sem metadados.
 * - compor: a partir da foto do celular, sem serviço externo. O contorno que a IA marcou vira máscara (o que
 *   fica fora dele fica branco) e o produto é recortado, com nitidez leve. Sem contorno, vai a foto inteira.
 * - comporRecorte: a partir do PNG transparente do recorte de fundo (Photoroom).
 */
export class CompositorEcommerceSharp implements CompositorEcommercePorta {
  async compor(foto: ArquivoImagem, contorno: Ponto[] | null): Promise<Uint8Array> {
    let produto: Buffer;
    try {
      produto = await isolarProduto(foto.conteudo, contorno);
    } catch {
      throw new ErroValidacao('Não foi possível ler a foto. Fotografe de novo.');
    }
    return centralizarNoQuadrado(produto);
  }

  async comporRecorte(png: Uint8Array): Promise<Uint8Array> {
    let produto: Buffer;
    try {
      // Canal alfa todo zerado: o recorte não achou produto nenhum.
      const alfa = (await sharp(png).stats()).channels[3];
      if (alfa && alfa.max === 0) throw new Error('recorte vazio');
      const tamanho = Math.round(LADO * OCUPACAO);
      produto = await sharp(png).trim().resize(tamanho, tamanho, { fit: 'inside' }).png().toBuffer();
    } catch {
      // Recorte vazio (todo transparente) ou arquivo que não é imagem.
      throw new ErroValidacao('Não foi possível achar o produto na foto. Fotografe de novo, mais de perto.');
    }
    return centralizarNoQuadrado(produto);
  }
}

/** O produto (já do tamanho que ocupa) no centro do quadrado branco, em JPEG sRGB sem metadados. */
async function centralizarNoQuadrado(produto: Buffer): Promise<Uint8Array> {
  const jpeg = await sharp({ create: { width: LADO, height: LADO, channels: 3, background: '#ffffff' } })
    .composite([{ input: produto, gravity: 'center' }])
    .toColourspace('srgb')
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  return new Uint8Array(jpeg);
}

/** O produto sobre branco, recortado e já do tamanho que ocupa no quadrado (PNG). */
async function isolarProduto(conteudo: Uint8Array, contorno: Ponto[] | null): Promise<Buffer> {
  // rotate() sem ângulo endireita pela orientação EXIF: a mesma foto que a IA viu.
  const { data, info } = await sharp(conteudo).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: largura, height: altura } = info;
  const pontos = prepararContorno(contorno, largura, altura);

  let imagem = sharp(data, { raw: info });
  let regiao: Regiao = { left: 0, top: 0, width: largura, height: altura };
  if (pontos) {
    const ladoMaior = Math.max(largura, altura);
    const folga = Math.max(2, Math.round(ladoMaior * FOLGA));
    const suavizacao = Math.max(0.3, ladoMaior * SUAVIZACAO);
    const mascara = await mascaraDoContorno(pontos, largura, altura, folga, suavizacao);
    const sobreBranco = await imagem
      .joinChannel(mascara, { raw: { width: largura, height: altura, channels: 1 } })
      .flatten({ background: '#ffffff' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    imagem = sharp(sobreBranco.data, { raw: sobreBranco.info });
    // A suavização se espalha por cerca de 2 desvios: além disso a máscara já é zero (branco).
    regiao = regiaoDoContorno(pontos, folga + Math.ceil(2 * suavizacao), largura, altura);
  }

  const tamanho = Math.round(LADO * OCUPACAO);
  return imagem
    .extract(regiao)
    // Só nitidez leve: ajuste automático de contraste mudaria a cor da marca na embalagem.
    .sharpen({ sigma: 0.8 })
    .resize(tamanho, tamanho, { fit: 'inside' })
    .png()
    .toBuffer();
}

/** Máscara de um canal: branco dentro do contorno (um pouco expandido), preto fora, com a borda suavizada. */
async function mascaraDoContorno(
  pontos: readonly Ponto[],
  largura: number,
  altura: number,
  folga: number,
  suavizacao: number,
): Promise<Buffer> {
  const lista = pontos.map((ponto) => `${ponto.x.toFixed(1)},${ponto.y.toFixed(1)}`).join(' ');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}">` +
    '<rect width="100%" height="100%" fill="#000"/>' +
    `<polygon points="${lista}" fill="#fff" stroke="#fff" stroke-width="${folga * 2}" stroke-linejoin="round"/>` +
    '</svg>';
  return sharp(Buffer.from(svg))
    .resize(largura, altura, { fit: 'fill' })
    .flatten({ background: '#000000' })
    .extractChannel(0)
    .blur(suavizacao)
    .raw()
    .toBuffer();
}

/** Retângulo do contorno com a margem, dentro da foto. */
function regiaoDoContorno(pontos: readonly Ponto[], margem: number, largura: number, altura: number): Regiao {
  const limites = limitesDoContorno(pontos);
  const esquerda = Math.max(0, Math.floor(limites.x - margem));
  const topo = Math.max(0, Math.floor(limites.y - margem));
  const direita = Math.min(largura, Math.ceil(limites.x + limites.largura + margem));
  const base = Math.min(altura, Math.ceil(limites.y + limites.altura + margem));
  return { left: esquerda, top: topo, width: Math.max(1, direita - esquerda), height: Math.max(1, base - topo) };
}
