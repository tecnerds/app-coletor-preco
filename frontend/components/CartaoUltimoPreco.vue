<script setup lang="ts">
import type { UltimoPreco } from '~/types/api'
import { formatarDataRelativa } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

const props = defineProps<{ ultimoPreco: UltimoPreco; destaque?: boolean; atual?: boolean }>()

const subtitulo = computed(() =>
  [props.ultimoPreco.lojaRede, formatarDataRelativa(props.ultimoPreco.coletadoEm)].filter(Boolean).join(' · '),
)
</script>

<template>
  <v-card :variant="destaque ? 'tonal' : 'flat'" :color="destaque ? 'success' : undefined" border class="mb-2">
    <v-card-item>
      <v-card-title class="text-wrap">{{ ultimoPreco.lojaNome }}</v-card-title>
      <v-card-subtitle>{{ subtitulo }}</v-card-subtitle>
      <template #append>
        <div class="text-end">
          <div class="text-h6">{{ formatarPreco(ultimoPreco.preco) }}</div>
          <v-chip v-if="destaque" size="small" color="success" label>Menor preço</v-chip>
          <v-chip v-if="ultimoPreco.emPromocao" size="small" color="warning" label class="ml-1">Promoção</v-chip>
          <v-chip v-if="atual" size="small" color="primary" label class="ml-1">Loja atual</v-chip>
        </div>
      </template>
    </v-card-item>
  </v-card>
</template>
