<script setup lang="ts">
defineProps<{ mensagem: string; lojaNaoPropria?: boolean }>()
const emit = defineEmits<{ fechar: [] }>()
</script>

<template>
  <v-alert
    :model-value="!!mensagem"
    type="error"
    variant="tonal"
    closable
    class="mb-4"
    @update:model-value="emit('fechar')"
  >
    {{ mensagem }}
    <div v-if="lojaNaoPropria" class="mt-2">
      <v-btn variant="outlined" size="large" to="/estoque">Ir para o estoque</v-btn>
    </div>
  </v-alert>
</template>
