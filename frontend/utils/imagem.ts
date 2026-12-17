// Fotos dos produtos: endereço e redução antes do envio.

const LADO_MAXIMO_FOTO = 1280
/** A foto para identificar o produto vai maior: a IA lê o código impresso e a mesma foto vira a de e-commerce. */
export const LADO_FOTO_IDENTIFICACAO = 1600
const QUALIDADE_JPEG = 0.8

/** A API devolve /imagens/...; o navegador chega a ela por /api, na mesma origem do app. */
export function enderecoImagem(url: string): string {
  return `/api${url}`
}

/** Tamanho com o lado maior limitado, mantendo a proporção. Foto menor fica como está. */
export function dimensoesReduzidas(largura: number, altura: number, ladoMaximo: number) {
  const escala = Math.min(1, ladoMaximo / Math.max(largura, altura))
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) }
}

/**
 * A foto da câmera do celular tem vários MB; reduz para JPEG (até 1280 px por padrão) antes de enviar.
 * createImageBitmap já respeita a orientação da foto (EXIF).
 */
export async function reduzirFoto(arquivo: Blob, ladoMaximo = LADO_MAXIMO_FOTO): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo)
  try {
    const { largura, altura } = dimensoesReduzidas(bitmap.width, bitmap.height, ladoMaximo)
    const canvas = document.createElement('canvas')
    canvas.width = largura
    canvas.height = altura
    const contexto = canvas.getContext('2d')
    if (!contexto) throw new Error('Canvas indisponível')
    contexto.drawImage(bitmap, 0, 0, largura, altura)
    return await new Promise<Blob>((resolver, rejeitar) =>
      canvas.toBlob((blob) => (blob ? resolver(blob) : rejeitar(new Error('Falha ao gerar a foto'))), 'image/jpeg', QUALIDADE_JPEG),
    )
  } finally {
    bitmap.close()
  }
}
