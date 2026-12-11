import { mdiBarcodeScan, mdiHistory, mdiAccountCircle, mdiWarehouse, mdiTagMultipleOutline, mdiTagSearchOutline } from '@mdi/js'

export interface ItemNavegacao {
  titulo: string
  para: string
  icone: string
}

export const itensNavegacao: ItemNavegacao[] = [
  { titulo: 'Coletar', para: '/coletar', icone: mdiBarcodeScan },
  { titulo: 'Consultar', para: '/consultar', icone: mdiTagSearchOutline },
  { titulo: 'Estoque', para: '/estoque', icone: mdiWarehouse },
  { titulo: 'Produtos', para: '/produtos', icone: mdiTagMultipleOutline },
  { titulo: 'Histórico', para: '/historico', icone: mdiHistory },
  { titulo: 'Perfil', para: '/perfil', icone: mdiAccountCircle },
]
