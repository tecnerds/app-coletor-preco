<script setup lang="ts">
import { mdiStorefront } from '@mdi/js'

/** Título da tela com a loja atual e o atalho para trocar. */
defineProps<{ titulo: string }>()

const { loja } = useLojaAtual()
</script>

<template>
  <div class="d-flex align-center ga-1 mb-4">
    <h1 class="text-h5 font-weight-bold me-auto">{{ titulo }}</h1>
    <v-chip :prepend-icon="mdiStorefront" class="loja-atual">
      <span class="text-truncate">{{ loja?.nome }}</span>
    </v-chip>
    <v-btn variant="text" to="/loja">Trocar</v-btn>
  </div>
</template>

<style scoped>
/* Nome de loja comprido encolhe com "…" em vez de empurrar o Trocar para fora da tela. */
.loja-atual {
  min-width: 0;
  max-width: 55%;
}
</style>
