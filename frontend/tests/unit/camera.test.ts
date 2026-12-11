import { describe, expect, it } from 'vitest'
import { cameraAoVivoDisponivel, mensagemErroCamera } from '../../app/utils/camera'

const erroComNome = (name: string) => Object.assign(new Error('x'), { name })

describe('mensagemErroCamera', () => {
  it('NotAllowedError orienta a liberar a câmera no Safari', () => {
    expect(mensagemErroCamera(erroComNome('NotAllowedError'))).toBe(
      'Permita o acesso à câmera em Ajustes › Safari › Câmera',
    )
  })

  it('NotFoundError avisa que não há câmera', () => {
    expect(mensagemErroCamera(erroComNome('NotFoundError'))).toBe('Nenhuma câmera encontrada')
  })

  it('InsecureContextError avisa que a câmera exige HTTPS', () => {
    expect(mensagemErroCamera(erroComNome('InsecureContextError'))).toBe('A câmera exige HTTPS')
  })

  it.each([erroComNome('OutroErro'), new Error('boom'), null, undefined, 'texto'])(
    'qualquer outro erro (%s) usa a mensagem genérica',
    (erro) => {
      expect(mensagemErroCamera(erro)).toBe('Não foi possível abrir a câmera')
    },
  )
})

describe('cameraAoVivoDisponivel', () => {
  const comGetUserMedia = { mediaDevices: { getUserMedia: () => Promise.resolve() } }

  it('é verdadeiro em contexto seguro (HTTPS ou localhost) com getUserMedia', () => {
    expect(cameraAoVivoDisponivel({ isSecureContext: true, navigator: comGetUserMedia })).toBe(true)
  })

  it('é falso em HTTP pela rede local (contexto inseguro)', () => {
    expect(cameraAoVivoDisponivel({ isSecureContext: false, navigator: comGetUserMedia })).toBe(false)
  })

  it('é falso quando o navegador não expõe getUserMedia', () => {
    expect(cameraAoVivoDisponivel({ isSecureContext: true, navigator: {} })).toBe(false)
    expect(cameraAoVivoDisponivel({ isSecureContext: true, navigator: { mediaDevices: {} } })).toBe(false)
  })
})
