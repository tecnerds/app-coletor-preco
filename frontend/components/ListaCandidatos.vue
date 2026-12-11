<script setup lang="ts">
import { mdiPackageVariantClosed } from '@mdi/js'
import type { PrecoNaLoja } from '~/types/api'
import { enderecoImagem } from '~/utils/imagem'
import { formatarPreco } from '~/utils/preco'

/** Produtos que podem ser o da foto (busca pelo nome que a IA leu): o repositor escolhe. */
defineProps<{ produtos: PrecoNaLoja[] }>()

const emit = defineEmits<{ escolher: [item: PrecoNaLoja]; nenhum: [] }>()

const subtitulo = (item: PrecoNaLoja) =>
  [item.codigo ? `Cód. ${item.codigo}` : null, item.produto.ean ? `EAN ${item.produto.ean}` : null].filter(Boolean).join(' · ')
</script>

<template>
  <div class="mb-4">
    <h2 class="text-subtitle-1 font-weight-medium mb-2">É este produto?</h2>
    <v-list lines="two" border rounded>
      <v-list-item
        v-for="item in produtos"
        :key="item.produto.id"
        :title="item.produto.nome"
        :subtitle="subtitulo(item)"
        min-height="64"
        @click="emit('escolher', item)"
      >
        <template #prepend>
          <v-avatar size="48" rounded color="surface-variant" class="me-3">
            <v-img v-if="item.imagem" :src="enderecoImagem(item.imagem)" cover alt="" />
            <v-icon v-else :icon="mdiPackageVariantClosed" />
          </v-avatar>
        </template>
        <template #append>
          <div v-if="item.preco !== null" class="text-h6 font-weight-bold text-no-wrap ms-2">{{ formatarPreco(item.preco) }}</div>
          <div v-else class="text-body-2 text-medium-emphasis text-no-wrap ms-2">sem preço</div>
        </template>
      </v-list-item>
    </v-list>
    <v-btn variant="text" class="mt-2" @click="emit('nenhum')">Nenhum destes</v-btn>
  </div>
</template>
