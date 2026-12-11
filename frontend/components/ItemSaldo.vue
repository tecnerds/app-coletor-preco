<script setup lang="ts">
import type { SaldoProduto } from '~/types/estoque'
import { formatarDataHora } from '~/utils/datas'
import { formatarQuantidade } from '~/utils/quantidade'

const props = defineProps<{ saldo: SaldoProduto }>()

const identificacao = computed(() => props.saldo.ean ?? `Cód. ${props.saldo.codigoLoja ?? '—'}`)
const inventario = computed(() =>
  props.saldo.ultimoInventarioEm ? `Inventário: ${formatarDataHora(props.saldo.ultimoInventarioEm)}` : 'Sem inventário',
)
const negativo = computed(() => Number(props.saldo.saldo) < 0)
</script>

<template>
  <v-list-item min-height="64">
    <v-list-item-title class="text-wrap">{{ saldo.nome }}</v-list-item-title>
    <v-list-item-subtitle>{{ identificacao }} · {{ inventario }}</v-list-item-subtitle>
    <template #append>
      <span class="saldo text-subtitle-1 font-weight-medium" :class="{ 'text-error': negativo }">
        {{ formatarQuantidade(saldo.saldo, saldo.unidade) }}
      </span>
    </template>
  </v-list-item>
</template>
