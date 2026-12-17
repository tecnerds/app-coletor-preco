<script setup lang="ts">
import type { ColetaDetalhada } from '~/types/api'
import { formatarDataHora } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

const props = defineProps<{
  coleta: ColetaDetalhada
  /** Na lista de toda a equipe, diz quem coletou. */
  mostrarQuem?: boolean
}>()

const subtitulo = computed(() =>
  [
    props.coleta.lojaNome,
    formatarDataHora(props.coleta.coletadoEm),
    props.mostrarQuem ? `por ${props.coleta.coletadoPorNome}` : null,
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <v-list-item :title="coleta.produtoNome" :subtitle="subtitulo" min-height="64">
    <template #append>
      <div class="text-end">
        <div class="text-subtitle-1 font-weight-medium">{{ formatarPreco(coleta.preco) }}</div>
        <v-chip v-if="coleta.emPromocao" size="small" color="warning" label>Promoção</v-chip>
      </div>
    </template>
  </v-list-item>
</template>
