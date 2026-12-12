import { mdiAccountCircle, mdiTagSearchOutline, mdiWarehouse } from '@mdi/js'

export interface ItemNavegacao {
  titulo: string
  para: string
  icone: string
}

/** Onde o app abre: a consulta de preço, que é o uso principal dos repositores. */
export const PAGINA_INICIAL = '/consultar'

/** O menu: Preço (consultar e registrar), Estoque só na loja própria, e Perfil (loja, Minhas coletas, sair). */
export function itensNavegacao(lojaPropria: boolean): ItemNavegacao[] {
  return [
    { titulo: 'Preço', para: PAGINA_INICIAL, icone: mdiTagSearchOutline },
    ...(lojaPropria ? [{ titulo: 'Estoque', para: '/estoque', icone: mdiWarehouse }] : []),
    { titulo: 'Perfil', para: '/perfil', icone: mdiAccountCircle },
  ]
}
