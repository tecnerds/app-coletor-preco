<script setup lang="ts">
import { mdiPackageVariantClosed } from '@mdi/js'
import type { PrecoNaLoja } from '~/types/api'
import { enderecoImagem } from '~/utils/imagem'
import { formatarPreco } from '~/utils/preco'

/** Linha de uma lista de produtos: foto, nome e o último preço nesta loja. */
defineProps<{ item: PrecoNaLoja; subtitulo: string }>()
</script>

<template>
  <v-list-item :title="item.produto.nome" :subtitle="subtitulo" min-height="64" class="item-produto">
    <template #prepend>
      <div class="miniatura me-3" :class="{ 'miniatura--vazia': !item.imagem }">
        <v-img v-if="item.imagem" :src="enderecoImagem(item.imagem)" aspect-ratio="1" alt="" />
        <v-icon v-else :icon="mdiPackageVariantClosed" class="text-medium-emphasis" />
      </div>
    </template>
    <template #append>
      <div class="text-end ms-2">
        <div v-if="item.preco !== null" class="text-h6 font-weight-bold text-no-wrap">{{ formatarPreco(item.preco) }}</div>
        <div v-else class="text-body-2 text-medium-emphasis text-no-wrap">sem preço</div>
        <v-chip v-if="item.emPromocao" size="x-small" color="primary" variant="flat" label>Promoção</v-chip>
      </div>
    </template>
  </v-list-item>
</template>

<style scoped>
/* A foto inteira, sem cortar, no mesmo fundo branco da foto de e-commerce. */
.miniatura {
  display: grid;
  place-items: center;
  flex: none;
  width: 56px;
  height: 56px;
  padding: 4px;
  border-radius: 10px;
  overflow: hidden;
  background: #fff;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.miniatura .v-img {
  width: 100%;
}
.miniatura--vazia {
  background: rgba(var(--v-theme-on-surface), 0.04);
}
/* Nomes parecidos ("ACUCAR CRISTAL 2KG" e "5KG") só se distinguem pelo fim: até três linhas antes de cortar no "…". */
.item-produto :deep(.v-list-item-title) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  white-space: normal;
  line-height: 1.35;
  /* Sem hifenizar marcas ("CO-AGRO"); palavra que não cabe na linha quebra onde der. */
  hyphens: manual;
  overflow-wrap: anywhere;
}
</style>
