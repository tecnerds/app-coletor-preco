/** Telas só do administrador. A API também recusa; aqui é para não abrir uma tela que só daria erro. */
export default defineNuxtRouteMiddleware(async () => {
  const { usuario, ehAdmin, carregarPerfil } = useAutenticacao()
  if (!usuario.value) {
    // Depois de recarregar a página só o token sobrevive; o perfil é buscado de novo.
    try {
      await carregarPerfil()
    } catch {
      return navigateTo('/perfil')
    }
  }
  if (!ehAdmin.value) return navigateTo('/perfil')
})
