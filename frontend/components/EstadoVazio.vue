<script setup lang="ts">
defineProps<{
  mensagem: string
  dica?: string
  icone?: string
}>()
</script>

<template>
  <div class="estado-vazio text-center py-10 px-4">
    <v-icon v-if="icone" :icon="icone" size="56" color="medium-emphasis" class="mb-3" aria-hidden="true" />
    <p class="text-subtitle-1 font-weight-medium">{{ mensagem }}</p>
    <p v-if="dica" class="text-body-2 text-medium-emphasis mt-1">{{ dica }}</p>
    <slot />
  </div>
</template>
