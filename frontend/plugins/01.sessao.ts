import type { LojaAtual } from '~/composables/useSessao'

/**
 * Cria os cookies no escopo do app (únicos refs compartilhados do useCookie), copia para o
 * useState e grava de volta a cada mudança. O cookie serve só para persistir entre recargas.
 */
export default defineNuxtPlugin(() => {
  const cookieToken = useCookie<string | null>('token_acesso', {
    maxAge: 8 * 60 * 60,
    sameSite: 'lax',
    secure: !import.meta.dev,
  })
  const cookieLoja = useCookie<LojaAtual | null>('loja_atual', {
    maxAge: 30 * 24 * 60 * 60,
    sameSite: 'lax',
    secure: !import.meta.dev,
  })

  const token = useTokenAcesso()
  const { loja } = useLojaAtual()
  token.value = cookieToken.value ?? null
  loja.value = cookieLoja.value ?? null

  watch(token, (valor) => {
    cookieToken.value = valor
  })
  watch(loja, (valor) => {
    cookieLoja.value = valor
  })
})
