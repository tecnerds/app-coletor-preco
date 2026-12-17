import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import LoginPagina from '~/pages/login.vue'

const { entrar, navegarPara } = vi.hoisted(() => ({ entrar: vi.fn(), navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)
mockNuxtImport('useAutenticacao', () => () => ({ entrar }))

async function preencherEEnviar(wrapper: Awaited<ReturnType<typeof mountSuspended>>) {
  await wrapper.find('input[autocomplete="username"]').setValue('ana@x.com')
  await wrapper.find('input[autocomplete="current-password"]').setValue('senha1234')
  await wrapper.find('form').trigger('submit')
  await vi.waitFor(() => expect(entrar).toHaveBeenCalled())
  await flushPromises()
}

describe('página de login', () => {
  beforeEach(() => {
    entrar.mockReset().mockResolvedValue(undefined)
    navegarPara.mockReset()
  })

  it('envia e-mail e senha para entrar e vai para a página inicial', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    await preencherEEnviar(wrapper)
    expect(entrar).toHaveBeenCalledWith('ana@x.com', 'senha1234')
    expect(navegarPara).toHaveBeenCalledWith('/consultar')
  })

  it('volta para o caminho interno de redirecionar', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login?redirecionar=/produtos' })
    await preencherEEnviar(wrapper)
    expect(navegarPara).toHaveBeenCalledWith('/produtos')
  })

  it('ignora redirecionar externo', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login?redirecionar=//evil.com' })
    await preencherEEnviar(wrapper)
    expect(navegarPara).toHaveBeenCalledWith('/consultar')
  })

  it('conta desativada mostra o motivo que a API deu', async () => {
    entrar.mockRejectedValue({ status: 403, data: { erro: 'Conta desativada. Fale com o administrador.' } })
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain('Conta desativada. Fale com o administrador.')
  })

  it('não oferece criar conta: quem cria é o administrador', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    expect(wrapper.find('a[href="/cadastro"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Peça ao administrador')
  })

  it('mostra alerta com 401', async () => {
    entrar.mockRejectedValue({ status: 401, data: { erro: 'Credenciais inválidas' } })
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain('E-mail ou senha incorretos')
    expect(navegarPara).not.toHaveBeenCalled()
  })

  it('mostra a mensagem de erro de rede', async () => {
    entrar.mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    await preencherEEnviar(wrapper)
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })

  it('não envia com campos vazios', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(entrar).not.toHaveBeenCalled()
  })

  it('com ?expirou=1 mostra o aviso de sessão expirada', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login?expirou=1' })
    expect(wrapper.text()).toContain('Sua sessão expirou. Entre novamente.')
  })

  it('sem ?expirou não mostra o aviso', async () => {
    const wrapper = await mountSuspended(LoginPagina, { route: '/login' })
    expect(wrapper.text()).not.toContain('Sua sessão expirou')
  })
})
