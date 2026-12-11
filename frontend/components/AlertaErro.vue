<script setup lang="ts">
import { mdiRefresh } from '@mdi/js'

defineProps<{
  mensagem: string
  /** Esconde o botão de nova tentativa quando não há o que repetir. */
  semAcao?: boolean
}>()

defineEmits<{ 'tentar-novamente': [] }>()
</script>

<template>
  <v-alert type="error" variant="tonal" role="alert" class="mb-4">
    {{ mensagem }}
    <template v-if="!semAcao" #append>
      <v-btn variant="text" size="large" :prepend-icon="mdiRefresh" @click="$emit('tentar-novamente')">
        Tentar de novo
      </v-btn>
    </template>
  </v-alert>
</template>
