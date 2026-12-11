<script setup lang="ts">
import { mdiCameraOutline } from '@mdi/js'

/** Botão que abre a câmera traseira do celular (no computador, o seletor de arquivos) e emite a foto. */
withDefaults(defineProps<{ rotulo?: string; carregando?: boolean }>(), {
  rotulo: 'Fotografar produto',
  carregando: false,
})

const emit = defineEmits<{ foto: [arquivo: File] }>()

const campoArquivo = ref<HTMLInputElement | null>(null)

function aoEscolher(evento: Event) {
  const campo = evento.target as HTMLInputElement
  const arquivo = campo.files?.[0]
  if (arquivo) emit('foto', arquivo)
  // Permite escolher a mesma foto de novo depois de um erro.
  campo.value = ''
}
</script>

<template>
  <v-btn v-bind="$attrs" :prepend-icon="mdiCameraOutline" :loading="carregando" @click="campoArquivo?.click()">
    {{ rotulo }}
  </v-btn>
  <!-- capture: no celular abre direto a câmera traseira. -->
  <input ref="campoArquivo" type="file" accept="image/*" capture="environment" hidden @change="aoEscolher" >
</template>
