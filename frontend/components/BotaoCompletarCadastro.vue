<script setup lang="ts">
import { mdiChevronRight, mdiClipboardEditOutline } from '@mdi/js'
import type { CampoCadastro } from '~/types/api'
import { descreverPendencias } from '~/utils/cadastro'

/** Abaixo do preço, sem chamar atenção: o que falta no cadastro e o atalho para completar pela câmera. */
defineProps<{ pendencias: CampoCadastro[] }>()

const emit = defineEmits<{ completar: [] }>()
</script>

<template>
  <v-list-item
    border
    rounded
    lines="two"
    min-height="56"
    class="mb-4"
    :prepend-icon="mdiClipboardEditOutline"
    :append-icon="mdiChevronRight"
    title="Completar cadastro"
    :subtitle="`Falta ${descreverPendencias(pendencias)}`"
    @click="emit('completar')"
  />
</template>
