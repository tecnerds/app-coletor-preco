import { PAGINA_INICIAL } from '~/utils/navegacao'

const ROTAS_PUBLICAS = ['/login', '/cadastro']

export default defineNuxtRouteMiddleware((to) => {
  const estaLogado = !!useTokenAcesso().value
  const publica = ROTAS_PUBLICAS.includes(to.path)

  if (!estaLogado && !publica) {
    return navigateTo({ path: '/login', query: { redirecionar: to.fullPath } })
  }
  if (estaLogado && publica) {
    return navigateTo(PAGINA_INICIAL)
  }
})
