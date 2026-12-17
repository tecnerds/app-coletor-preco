<script setup lang="ts">
import type { SaldoProduto } from '~/types/estoque'
import { formatarDataHora } from '~/utils/datas'
import { corDoSaldo, formatarSaldo, naoInventariado } from '~/utils/saldo'

const props = defineProps<{ saldo: SaldoProduto }>()

const identificacao = computed(() => props.saldo.ean ?? `Cód. ${props.saldo.codigoLoja ?? '—'}`)
const inventario = computed(() => {
  if (props.saldo.ultimoInventarioEm) return `Inventário: ${formatarDataHora(props.saldo.ultimoInventarioEm)}`
  // O próprio saldo já diz "Não inventariado".
  return naoInventariado(props.saldo) ? null : 'Sem inventário'
})
const subtitulo = computed(() => [identificacao.value, inventario.value].filter(Boolean).join(' · '))
</script>

<template>
  <v-list-item min-height="64">
    <v-list-item-title class="text-wrap">{{ saldo.nome }}</v-list-item-title>
    <v-list-item-subtitle>{{ subtitulo }}</v-list-item-subtitle>
    <template #append>
      <span class="saldo text-subtitle-1 font-weight-medium" :class="corDoSaldo(saldo)">
        {{ formatarSaldo(saldo) }}
      </span>
    </template>
  </v-list-item>
</template>
