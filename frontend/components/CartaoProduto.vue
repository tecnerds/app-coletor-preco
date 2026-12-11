<script setup lang="ts">
import type { Produto } from '~/types/api'

const props = defineProps<{ produto: Produto }>()

const detalhes = computed(() => [props.produto.marca, props.produto.unidade].filter(Boolean).join(' · '))
</script>

<template>
  <v-card variant="tonal" class="mb-4">
    <v-card-item>
      <v-card-title class="text-wrap">{{ produto.nome }}</v-card-title>
      <v-card-subtitle v-if="detalhes">{{ detalhes }}</v-card-subtitle>
    </v-card-item>
    <v-card-text class="text-medium-emphasis pt-0">{{ produto.ean ? `EAN ${produto.ean}` : 'Sem EAN' }}</v-card-text>
  </v-card>
</template>
