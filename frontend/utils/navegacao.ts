import { mdiBarcodeScan, mdiHistory, mdiAccountCircle, mdiWarehouse, mdiTagSearchOutline } from '@mdi/js'

export interface ItemNavegacao {
  titulo: string
  para: string
  icone: string
}

/** Onde o app abre: a consulta de preço, que é o uso principal dos repositores. */
export const PAGINA_INICIAL = '/consultar'

export const itensNavegacao: ItemNavegacao[] = [
  { titulo: 'Preço', para: PAGINA_INICIAL, icone: mdiTagSearchOutline },
  { titulo: 'Coletar', para: '/coletar', icone: mdiBarcodeScan },
  { titulo: 'Estoque', para: '/estoque', icone: mdiWarehouse },
  { titulo: 'Histórico', para: '/historico', icone: mdiHistory },
  { titulo: 'Perfil', para: '/perfil', icone: mdiAccountCircle },
]
