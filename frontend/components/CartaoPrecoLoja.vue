<script setup lang="ts">
import type { Produto, UltimoPreco } from '~/types/api'
import { formatarDataRelativa } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

/** Preço do produto na loja atual, grande, para o repositor ler (ou mostrar) ao cliente. */
const props = defineProps<{
  produto: Produto
  /** Último preço nesta loja; null quando ainda não foi registrado. */
  preco: UltimoPreco | null
  /** Código interno da loja (o da etiqueta). */
  codigo?: string | null
  menorPreco?: boolean
}>()

const identificacao = computed(() =>
  [props.codigo ? `Cód. ${props.codigo}` : null, props.produto.ean ? `EAN ${props.produto.ean}` : null, props.produto.unidade]
    .filter(Boolean)
    .join(' · '),
)

const atualizado = computed(() => {
  if (!props.preco) return ''
  const quando = formatarDataRelativa(props.preco.coletadoEm)
  // Datas antigas vêm como dd/mm/aaaa: "Atualizado em 20/11/2026".
  return /^\d/.test(quando) ? `Atualizado em ${quando}` : `Atualizado ${quando}`
})
</script>

<template>
  <v-card variant="tonal" color="primary" class="mb-4">
    <v-card-item>
      <v-card-title class="text-wrap text-h6">{{ produto.nome }}</v-card-title>
      <v-card-subtitle v-if="identificacao">{{ identificacao }}</v-card-subtitle>
    </v-card-item>
    <v-card-text>
      <template v-if="preco">
        <div data-testid="preco-loja" class="text-h3 font-weight-bold text-high-emphasis">
          {{ formatarPreco(preco.preco) }}
        </div>
        <div class="d-flex flex-wrap align-center ga-2 mt-2">
          <v-chip v-if="preco.emPromocao" color="warning" label>Promoção</v-chip>
          <v-chip v-if="menorPreco" color="success" label>Menor preço</v-chip>
          <span class="text-body-2 text-medium-emphasis">{{ atualizado }}</span>
        </div>
      </template>
      <div v-else class="text-h6 text-medium-emphasis">Sem preço registrado nesta loja</div>
    </v-card-text>
  </v-card>
</template>
