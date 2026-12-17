import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import UsuariosPagina from '~/pages/usuarios.vue'
import * as servico from '~/servicos/usuarios'
import type { Usuario } from '~/types/api'

vi.mock('~/servicos/usuarios', () => ({ listarUsuarios: vi.fn(), criarUsuario: vi.fn(), atualizarUsuario: vi.fn() }))

const ana: Usuario = { id: 1, nome: 'Ana', email: 'ana@x.com', perfil: 'admin', ativo: true, criadoEm: '' }
const beto: Usuario = { id: 2, nome: 'Beto', email: 'beto@x.com', perfil: 'repositor', ativo: true, criadoEm: '' }

async function montar() {
  const wrapper = await mountSuspended(UsuariosPagina, { route: '/usuarios', attachTo: document.body })
  await flushPromises()
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof montar>>
const item = (w: Wrapper, nome: string) => w.findAll('.v-list-item').find((i) => i.text().includes(nome))!
const botaoNaTela = (rotulo: string) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(rotulo)) as HTMLButtonElement | undefined
async function tocar(rotulo: string) {
  botaoNaTela(rotulo)!.click()
  await flushPromises()
}
async function preencher(campo: string, valor: string) {
  const input = document.querySelector(campo) as HTMLInputElement
  input.value = valor
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

describe('página /usuarios', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    useTokenAcesso().value = 'token'
    useState('usuario').value = ana
    vi.mocked(servico.listarUsuarios).mockReset().mockResolvedValue([ana, beto])
    vi.mocked(servico.criarUsuario).mockReset()
    vi.mocked(servico.atualizarUsuario).mockReset()
  })

  it('lista as contas com o perfil e marca a própria e as desativadas', async () => {
    vi.mocked(servico.listarUsuarios).mockResolvedValue([ana, { ...beto, ativo: false }])
    const wrapper = await montar()
    expect(item(wrapper, 'Ana').text()).toContain('Administrador')
    expect(item(wrapper, 'Ana').text()).toContain('Você')
    expect(item(wrapper, 'Beto').text()).toContain('beto@x.com')
    expect(item(wrapper, 'Beto').text()).toContain('Desativada')
  })

  it('Desativar muda a conta e a lista', async () => {
    vi.mocked(servico.atualizarUsuario).mockResolvedValue({ ...beto, ativo: false })
    const wrapper = await montar()
    await item(wrapper, 'Beto').trigger('click')
    await flushPromises()
    await tocar('Desativar conta')

    expect(servico.atualizarUsuario).toHaveBeenCalledWith(expect.anything(), 2, { ativo: false })
    expect(item(wrapper, 'Beto').text()).toContain('Desativada')
  })

  it('conta desativada oferece Reativar', async () => {
    vi.mocked(servico.listarUsuarios).mockResolvedValue([ana, { ...beto, ativo: false }])
    vi.mocked(servico.atualizarUsuario).mockResolvedValue(beto)
    const wrapper = await montar()
    await item(wrapper, 'Beto').trigger('click')
    await flushPromises()
    await tocar('Reativar conta')
    expect(servico.atualizarUsuario).toHaveBeenCalledWith(expect.anything(), 2, { ativo: true })
  })

  it('Tornar administrador muda o perfil', async () => {
    vi.mocked(servico.atualizarUsuario).mockResolvedValue({ ...beto, perfil: 'admin' })
    const wrapper = await montar()
    await item(wrapper, 'Beto').trigger('click')
    await flushPromises()
    await tocar('Tornar administrador')
    expect(servico.atualizarUsuario).toHaveBeenCalledWith(expect.anything(), 2, { perfil: 'admin' })
    expect(item(wrapper, 'Beto').text()).toContain('Administrador')
  })

  it('erro ao mudar aparece na folha, que continua aberta', async () => {
    vi.mocked(servico.atualizarUsuario).mockRejectedValue({ status: 422, data: { erro: 'O app precisa de pelo menos um administrador ativo' } })
    const wrapper = await montar()
    await item(wrapper, 'Beto').trigger('click')
    await flushPromises()
    await tocar('Desativar conta')
    expect(document.body.textContent).toContain('O app precisa de pelo menos um administrador ativo')
    expect(botaoNaTela('Desativar conta')).toBeDefined()
  })

  it('tocar na própria conta não abre nada: ninguém se desativa por engano', async () => {
    const wrapper = await montar()
    await item(wrapper, 'Ana').trigger('click')
    await flushPromises()
    expect(botaoNaTela('Desativar conta')).toBeUndefined()
  })

  it('Nova conta cria um repositor e o mostra na lista', async () => {
    const caio: Usuario = { ...beto, id: 3, nome: 'Caio', email: 'caio@x.com' }
    vi.mocked(servico.criarUsuario).mockResolvedValue(caio)
    const wrapper = await montar()
    await tocar('Nova conta')
    await preencher('input[name="nome"]', ' Caio ')
    await preencher('input[name="email"]', 'caio@x.com')
    await preencher('input[name="senha"]', 'senha-inicial')
    await tocar('Criar conta')
    await vi.waitFor(() => expect(servico.criarUsuario).toHaveBeenCalled())
    await flushPromises()

    expect(servico.criarUsuario).toHaveBeenCalledWith(expect.anything(), {
      nome: 'Caio',
      email: 'caio@x.com',
      senha: 'senha-inicial',
      perfil: 'repositor',
    })
    expect(item(wrapper, 'Caio')).toBeDefined()
  })

  it('e-mail repetido avisa no formulário', async () => {
    vi.mocked(servico.criarUsuario).mockRejectedValue({ status: 409, data: { erro: 'E-mail já cadastrado' } })
    await montar()
    await tocar('Nova conta')
    await preencher('input[name="nome"]', 'Caio')
    await preencher('input[name="email"]', 'beto@x.com')
    await preencher('input[name="senha"]', 'senha-inicial')
    await tocar('Criar conta')
    await vi.waitFor(() => expect(document.body.textContent).toContain('E-mail já cadastrado'))
  })

  it('erro ao carregar oferece tentar de novo', async () => {
    vi.mocked(servico.listarUsuarios).mockRejectedValue(new TypeError('Failed to fetch'))
    expect((await montar()).text()).toContain('Sem conexão com o servidor')
  })
})
