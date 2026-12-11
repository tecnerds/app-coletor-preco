interface ContextoNavegador {
  isSecureContext?: boolean
  navigator?: { mediaDevices?: { getUserMedia?: unknown } }
}

/**
 * A câmera ao vivo (getUserMedia) só existe em contexto seguro: HTTPS ou localhost.
 * Em HTTP pela rede local o leitor usa o modo foto, que não tem essa exigência.
 */
export function cameraAoVivoDisponivel(contexto: ContextoNavegador = globalThis as ContextoNavegador): boolean {
  return contexto.isSecureContext === true && typeof contexto.navigator?.mediaDevices?.getUserMedia === 'function'
}

/** Traduz o erro do leitor de câmera (DOMException ou erro do vue-qrcode-reader) para o usuário. */
export function mensagemErroCamera(erro: unknown): string {
  const nome = typeof erro === 'object' && erro !== null ? (erro as { name?: string }).name : undefined
  switch (nome) {
    case 'NotAllowedError':
      return 'Permita o acesso à câmera em Ajustes › Safari › Câmera'
    case 'NotFoundError':
      return 'Nenhuma câmera encontrada'
    case 'InsecureContextError':
      return 'A câmera exige HTTPS'
    default:
      return 'Não foi possível abrir a câmera'
  }
}
