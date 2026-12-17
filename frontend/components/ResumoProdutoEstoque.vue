<script setup lang="ts">
import type { Produto } from '~/types/api'
import type { SaldoProduto } from '~/types/estoque'
import { corDoSaldo, formatarSaldo } from '~/utils/saldo'

const props = defineProps<{ produto: Produto; saldo: SaldoProduto }>()

const detalhes = computed(() => [props.produto.marca, props.produto.unidade].filter(Boolean).join(' · '))
</script>

<template>
  <v-card variant="tonal" class="mb-4">
    <v-card-item>
      <v-card-title class="text-wrap">{{ produto.nome }}</v-card-title>
      <v-card-subtitle v-if="detalhes">{{ detalhes }}</v-card-subtitle>
    </v-card-item>
    <v-card-text class="pt-0">
      <div class="text-medium-emphasis">{{ produto.ean ? `EAN ${produto.ean}` : 'Sem EAN' }}</div>
      <div class="text-h6 mt-2" :class="corDoSaldo(saldo)">
        Saldo no sistema: {{ formatarSaldo(saldo) }}
      </div>
    </v-card-text>
  </v-card>
</template>
