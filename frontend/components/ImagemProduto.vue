<script setup lang="ts">
import { mdiPackageVariantClosed } from '@mdi/js'
import type { ImagemProduto } from '~/types/api'
import { enderecoImagem } from '~/utils/imagem'

/** Foto do produto para o repositor conferir. A foto própria vem de "Fotografar produto". */
defineProps<{
  imagem: ImagemProduto | null
  carregando: boolean
}>()
</script>

<template>
  <div class="mb-4">
    <template v-if="imagem">
      <v-img :src="enderecoImagem(imagem.url)" height="160" contain alt="Foto do produto" class="rounded" />
      <p v-if="imagem.origem === 'openfoodfacts'" class="text-caption text-medium-emphasis text-center mt-1">
        Foto: Open Food Facts (CC BY-SA)
      </p>
    </template>
    <v-skeleton-loader v-else-if="carregando" data-testid="imagem-carregando" type="image" height="160" />
    <v-sheet
      v-else
      data-testid="imagem-vazia"
      height="96"
      rounded
      color="surface-variant"
      class="d-flex align-center justify-center"
    >
      <v-icon :icon="mdiPackageVariantClosed" size="40" class="text-medium-emphasis" />
    </v-sheet>
  </div>
</template>
