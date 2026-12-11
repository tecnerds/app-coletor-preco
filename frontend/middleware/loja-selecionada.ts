export default defineNuxtRouteMiddleware(() => {
  if (!useLojaAtual().temLoja.value) {
    return navigateTo('/loja')
  }
})
