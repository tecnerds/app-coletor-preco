import { criarClienteApi, type ClienteApi } from '~/utils/cliente-api'

export default defineNuxtPlugin((nuxtApp) => {
  const token = useTokenAcesso()
  const { limpar: limparLoja } = useLojaAtual()

  const api = criarClienteApi({
    obterToken: () => token.value,
    // Roda num callback do $fetch, fora do contexto do Nuxt.
    aoExpirarSessao: () => {
      void nuxtApp.runWithContext(() => {
        token.value = null
        limparLoja()
        return navigateTo('/login?expirou=1')
      })
    },
  })

  return { provide: { api } }
})

declare module '#app' {
  interface NuxtApp {
    $api: ClienteApi
  }
}
declare module 'vue' {
  interface ComponentCustomProperties {
    $api: ClienteApi
  }
}
