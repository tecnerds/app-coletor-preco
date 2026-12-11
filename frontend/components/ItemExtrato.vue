<script setup lang="ts">
import { mdiClipboardCheckOutline, mdiCartOutline, mdiPackageDown, mdiTune } from '@mdi/js'
import type { ItemExtrato as ItemExtratoApi, TipoMovimento } from '~/types/estoque'
import { formatarDataHora } from '~/utils/datas'
import { formatarQuantidade } from '~/utils/quantidade'

const props = defineProps<{ item: ItemExtratoApi; unidade: string | null }>()

const tipos: Record<TipoMovimento, { rotulo: string; icone: string }> = {
  entrada: { rotulo: 'Entrada', icone: mdiPackageDown },
  venda: { rotulo: 'Venda', icone: mdiCartOutline },
  inventario: { rotulo: 'Inventário', icone: mdiClipboardCheckOutline },
  ajuste: { rotulo: 'Ajuste', icone: mdiTune },
}

const tipo = computed(() => tipos[props.item.tipo])
const numero = computed(() => Number(props.item.quantidade))
const quantidade = computed(() => `${numero.value > 0 ? '+' : ''}${formatarQuantidade(props.item.quantidade, props.unidade)}`)
const cor = computed(() => (numero.value > 0 ? 'text-success' : numero.value < 0 ? 'text-error' : ''))
const detalhes = computed(() =>
  [
    props.item.tipo === 'inventario' && props.item.quantidadeContada !== null
      ? `Contado: ${formatarQuantidade(props.item.quantidadeContada, props.unidade)}`
      : null,
    formatarDataHora(props.item.data),
    props.item.documento,
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <v-list-item :title="tipo.rotulo" :subtitle="detalhes" :prepend-icon="tipo.icone" min-height="64">
    <template #append>
      <div class="text-end">
        <div class="quantidade text-subtitle-1 font-weight-medium" :class="cor">{{ quantidade }}</div>
        <div class="text-caption text-medium-emphasis">Saldo: {{ formatarQuantidade(item.saldoAcumulado, unidade) }}</div>
      </div>
    </template>
  </v-list-item>
</template>
