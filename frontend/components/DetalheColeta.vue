<script setup lang="ts">
import { mdiDeleteOutline, mdiStorefront } from '@mdi/js'
import type { ColetaDetalhada } from '~/types/api'
import { formatarDataHora } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

/** Uma coleta de Minhas coletas: a loja e o preço dela (não os da loja atual), com Ver produto e Excluir. */
const props = defineProps<{
  coleta: ColetaDetalhada
  /** Loja aberta no app; se for outra, Ver produto avisa que vai trocar. */
  lojaAtualId: number | null
  ocupado: boolean
}>()
defineEmits<{ ver: []; excluir: [] }>()

const confirmandoExclusao = ref(false)
const outraLoja = computed(() => props.coleta.lojaId !== props.lojaAtualId)
</script>

<template>
  <div>
    <p class="text-subtitle-1 font-weight-medium">{{ coleta.produtoNome }}</p>
    <p class="text-h4 font-weight-bold my-2">{{ formatarPreco(coleta.preco) }}</p>
    <v-chip v-if="coleta.emPromocao" size="small" color="warning" label class="mb-2">Promoção</v-chip>
    <p class="d-flex align-center ga-2">
      <v-icon :icon="mdiStorefront" size="20" class="text-medium-emphasis" />
      {{ coleta.lojaNome }}
    </p>
    <p class="text-body-2 text-medium-emphasis mb-4">
      {{ formatarDataHora(coleta.coletadoEm) }} · por {{ coleta.coletadoPorNome }}
    </p>

    <div v-if="confirmandoExclusao" class="d-flex flex-column ga-2">
      <p>Excluir este preço? Ele sai das consultas, e o preço anterior volta a valer.</p>
      <v-btn color="error" size="large" block :loading="ocupado" @click="$emit('excluir')">Sim, excluir</v-btn>
      <v-btn variant="text" size="large" block :disabled="ocupado" @click="confirmandoExclusao = false">Cancelar</v-btn>
    </div>
    <div v-else class="d-flex flex-column ga-2">
      <v-btn color="primary" size="large" block class="botao-ver" :loading="ocupado" @click="$emit('ver')">
        {{ outraLoja ? `Trocar para ${coleta.lojaNome} e ver produto` : 'Ver produto' }}
      </v-btn>
      <v-btn
        v-if="coleta.podeExcluir"
        variant="tonal"
        color="error"
        size="large"
        block
        :prepend-icon="mdiDeleteOutline"
        :disabled="ocupado"
        @click="confirmandoExclusao = true"
      >
        Excluir
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
/* Nome de loja comprido quebra em duas linhas em vez de sair do botão. */
.botao-ver :deep(.v-btn__content) {
  white-space: normal;
}
</style>
