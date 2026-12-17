import { mdiAccountCircle, mdiFormatListChecks, mdiTagSearchOutline, mdiWarehouse } from '@mdi/js'

export interface ItemNavegacao {
  titulo: string
  para: string
  icone: string
}

/** Onde o app abre: a consulta de preço, que é o uso principal dos repositores. */
export const PAGINA_INICIAL = '/consultar'

/**
 * O menu: Preço (consultar e registrar), Coleta (o que falta nesta loja), Estoque só na loja própria, e
 * Perfil (loja, Minhas coletas, sair).
 */
export function itensNavegacao(lojaPropria: boolean): ItemNavegacao[] {
  return [
    { titulo: 'Preço', para: PAGINA_INICIAL, icone: mdiTagSearchOutline },
    { titulo: 'Coleta', para: '/coletar', icone: mdiFormatListChecks },
    ...(lojaPropria ? [{ titulo: 'Estoque', para: '/estoque', icone: mdiWarehouse }] : []),
    { titulo: 'Perfil', para: '/perfil', icone: mdiAccountCircle },
  ]
}
