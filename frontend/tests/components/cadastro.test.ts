import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import CadastroPagina from '~/pages/cadastro.vue'

const { cadastrar, navegarPara } = vi.hoisted(() => ({ cadastrar: vi.fn(), navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)
mockNuxtImport('useAutenticacao', () => () => ({ cadastrar }))

async function preencherEEnviar(wrapper: Awaited<ReturnType<typeof mountSuspended>>, senha = 'senha1234') {
  await wrapper.find('input[autocomplete="name"]').setValue('Ana')
  await wrapper.find('input[autocomplete="username"]').setValue('ana@x.com')
  await wrapper.find('input[autocomplete="new-password"]').setValue(senha)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  await new Promise((r) => setTimeout(r, 20))
  await flushPromises()
}

describe('página de cadastro', () => {
  beforeEach(() => {
    cadastrar.mockReset().mockResolvedValue(undefined)
    navegarPara.mockReset()
  })

  it('cadastra e vai para a página inicial', async () => {
    const wrapper = await mountSuspended(CadastroPagina, { route: '/cadastro' })
    await preencherEEnviar(wrapper)
    expect(cadastrar).toHaveBeenCalledWith({ nome: 'Ana', email: 'ana@x.com', senha: 'senha1234' })
    expect(navegarPara).toHaveBeenCalledWith('/consultar')
  })

  it('valida localmente a senha com menos de 8 caracteres', async () => {
    const wrapper = await mountSuspended(CadastroPagina, { route: '/cadastro' })
    await preencherEEnviar(wrapper, 'curta')
    expect(cadastrar).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('A senha deve ter no mínimo 8 caracteres')
  })

  it('com o cadastro fechado, mostra o motivo que a API deu', async () => {
    const motivo = 'O cadastro é feito pelo administrador. Peça a ele para criar a sua conta.'
    cadastrar.mockRejectedValue({ status: 403, data: { erro: motivo } })
    const wrapper = await mountSuspended(CadastroPagina, { route: '/cadastro' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain(motivo)
    expect(navegarPara).not.toHaveBeenCalled()
  })

  it('409 mostra "E-mail já cadastrado" no campo e-mail', async () => {
    cadastrar.mockRejectedValue({ status: 409, data: { erro: 'E-mail já cadastrado' } })
    const wrapper = await mountSuspended(CadastroPagina, { route: '/cadastro' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain('E-mail já cadastrado')
    expect(navegarPara).not.toHaveBeenCalled()
  })

  it('422 mostra o erro de cada campo vindo da API', async () => {
    cadastrar.mockRejectedValue({
      status: 422,
      data: { erro: 'Dados inválidos', detalhes: [{ campo: 'nome', mensagem: 'Nome muito curto' }] },
    })
    const wrapper = await mountSuspended(CadastroPagina, { route: '/cadastro' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain('Nome muito curto')
  })

  it('erro de rede aparece em um alerta', async () => {
    cadastrar.mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountSuspended(CadastroPagina, { route: '/cadastro' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })
})
