<script setup lang="ts">
import { mdiAlertOutline } from '@mdi/js'
import type { UltimoPreco } from '~/types/api'
import { formatarIdade } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

/** O preço digitado parece erro: mostra com o que ele foi comparado e deixa corrigir ou confirmar. */
defineProps<{
  preco: string
  referencia: UltimoPreco | null
  carregando: boolean
}>()
defineEmits<{ corrigir: []; confirmar: [] }>()
</script>

<template>
  <div>
    <v-alert type="warning" variant="tonal" :icon="mdiAlertOutline" class="mb-4">
      <p class="text-h5 font-weight-bold">{{ formatarPreco(preco) }}</p>
      <p v-if="referencia">
        Está muito diferente do último preço: <strong>{{ formatarPreco(referencia.preco) }}</strong>
        ({{ referencia.lojaNome }}, {{ formatarIdade(referencia.coletadoEm) }}).
      </p>
      <p v-else>É um preço alto, e este produto ainda não tem preço para comparar.</p>
      <p class="mt-2">Confira a etiqueta da gôndola.</p>
    </v-alert>
    <div class="d-flex flex-column ga-2">
      <v-btn color="primary" size="x-large" block :disabled="carregando" @click="$emit('corrigir')">Corrigir</v-btn>
      <v-btn variant="tonal" size="large" block :loading="carregando" @click="$emit('confirmar')">Está certo, salvar</v-btn>
    </div>
  </div>
</template>
