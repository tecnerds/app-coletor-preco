const MINUTO = 60_000
const HORA = 60 * MINUTO
const DIA = 24 * HORA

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

/** 'há 3 h', 'ontem', 'há 5 dias', 'há 2 meses', 'há 1 ano': há quanto tempo o preço foi coletado. */
export function formatarIdade(iso: string, agora: Date = new Date()): string {
  const diferenca = agora.getTime() - new Date(iso).getTime()
  if (diferenca < 48 * HORA) return formatarDataRelativa(iso, agora)
  const dias = Math.floor(diferenca / DIA)
  if (dias < 30) return `há ${dias} dias`
  if (dias < 365) {
    const meses = Math.floor(dias / 30)
    return meses === 1 ? 'há 1 mês' : `há ${meses} meses`
  }
  const anos = Math.floor(dias / 365)
  return anos === 1 ? 'há 1 ano' : `há ${anos} anos`
}

export type IdadePreco = 'recente' | 'atencao' | 'antigo'

/** Selo do preço: recente até 7 dias, atenção até 30 e antigo depois (hora de conferir na gôndola). */
export function idadeDoPreco(iso: string, agora: Date = new Date()): IdadePreco {
  const dias = Math.floor((agora.getTime() - new Date(iso).getTime()) / DIA)
  if (dias <= 7) return 'recente'
  if (dias <= 30) return 'atencao'
  return 'antigo'
}

/** '2026-09-19' → '19/09/2026' (sem passar por Date, para não sofrer com fuso). */
export function formatarDiaIso(dia: string): string {
  const [ano, mes, d] = dia.split('-')
  return `${d}/${mes}/${ano}`
}
