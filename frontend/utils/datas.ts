const MINUTO = 60_000
const HORA = 60 * MINUTO

// Os formatadores são criados a cada chamada para respeitar o fuso do navegador.
const opcoesData: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }

/** '2026-12-01T17:30:00.000Z' → '01/12/2026 14:30' (no fuso do navegador). */
export function formatarDataHora(iso: string): string {
  const data = new Date(iso)
  const dia = new Intl.DateTimeFormat('pt-BR', opcoesData).format(data)
  const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(data)
  return `${dia} ${hora}`
}

/** 'agora há pouco', 'há 5 min', 'há 3 h', 'ontem' e, a partir de 48 h, a data 'dd/mm/aaaa'. */
export function formatarDataRelativa(iso: string, agora: Date = new Date()): string {
  const diferenca = agora.getTime() - new Date(iso).getTime()
  if (diferenca < MINUTO) return 'agora há pouco'
  if (diferenca < HORA) return `há ${Math.floor(diferenca / MINUTO)} min`
  if (diferenca < 24 * HORA) return `há ${Math.floor(diferenca / HORA)} h`
  if (diferenca < 48 * HORA) return 'ontem'
  return new Intl.DateTimeFormat('pt-BR', opcoesData).format(new Date(iso))
}
