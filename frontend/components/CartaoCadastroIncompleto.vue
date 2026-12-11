<script setup lang="ts">
import { mdiClipboardEditOutline } from '@mdi/js'
import type { CampoCadastro } from '~/types/api'
import { descreverPendencias } from '~/utils/cadastro'

/** Avisa o que falta no cadastro do produto e oferece completar pela câmera. */
defineProps<{ pendencias: CampoCadastro[] }>()

const emit = defineEmits<{ completar: [] }>()
</script>

<template>
  <v-alert type="info" variant="tonal" :icon="mdiClipboardEditOutline" class="mb-4">
    <div class="font-weight-medium">Cadastro incompleto</div>
    <div class="text-body-2">Falta {{ descreverPendencias(pendencias) }}.</div>
    <v-btn color="primary" variant="flat" class="mt-2" @click="emit('completar')">Completar agora</v-btn>
  </v-alert>
</template>
