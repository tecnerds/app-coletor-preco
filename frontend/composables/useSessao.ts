import type { Loja } from '~/types/api'

/** `propria` é opcional porque cookies antigos não têm o campo (contam como false). */
export type LojaAtual = Pick<Loja, 'id' | 'nome' | 'rede'> & { propria?: boolean }

/** Fonte única e síncrona do token. O cookie só persiste entre recargas (ver plugins/01.sessao.ts). */
export function useTokenAcesso() {
  return useState<string | null>('token_acesso', () => null)
}

/** Loja escolhida para a coleta. */
export function useLojaAtual() {
  const loja = useState<LojaAtual | null>('loja_atual', () => null)
  const temLoja = computed(() => loja.value !== null)
  const ehPropria = computed(() => loja.value?.propria === true)

  function definir(nova: LojaAtual) {
    loja.value = { id: nova.id, nome: nova.nome, rede: nova.rede, propria: nova.propria === true }
  }

  function limpar() {
    loja.value = null
  }

  return { loja, temLoja, ehPropria, definir, limpar }
}
