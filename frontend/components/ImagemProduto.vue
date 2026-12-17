<script setup lang="ts">
import { mdiClose, mdiImagePlusOutline, mdiMagnifyPlusOutline, mdiPackageVariantClosed } from '@mdi/js'
import type { ImagemProduto } from '~/types/api'
import { enderecoImagem } from '~/utils/imagem'

/**
 * Vitrine do produto: a foto grande num quadro branco, como no e-commerce, que amplia ao tocar.
 * A foto própria vem de "Fotografar produto" ou de "Adicionar foto" (assistente de cadastro).
 */
const props = defineProps<{
  imagem: ImagemProduto | null
  carregando: boolean
  /** Nome do produto, para o texto alternativo e o botão de ampliar. */
  nome: string
  /** A foto está pendente no cadastro: oferece Adicionar foto. */
  podeAdicionar?: boolean
}>()
defineEmits<{ adicionar: [] }>()

const { mobile } = useDisplay()
const ampliada = ref(false)
const endereco = computed(() => (props.imagem ? enderecoImagem(props.imagem.url) : ''))
</script>

<template>
  <figure class="vitrine-produto">
    <template v-if="imagem">
      <button type="button" class="vitrine vitrine--foto" :aria-label="`Ampliar a foto de ${nome}`" @click="ampliada = true">
        <v-img :src="endereco" :alt="`Foto de ${nome}`" aspect-ratio="1" class="vitrine__imagem" />
        <span class="vitrine__lupa" aria-hidden="true">
          <v-icon :icon="mdiMagnifyPlusOutline" size="20" />
        </span>
      </button>
      <figcaption v-if="imagem.origem === 'openfoodfacts'" class="text-caption text-medium-emphasis text-center mt-2">
        Foto: Open Food Facts (CC BY-SA)
      </figcaption>
    </template>

    <v-skeleton-loader
      v-else-if="carregando"
      data-testid="imagem-carregando"
      :type="mobile ? 'list-item-avatar' : 'image'"
      :class="mobile ? 'sem-foto--linha' : 'vitrine'"
    />

    <!-- No celular, sem foto não vale um quadro: a linha baixa deixa o preço subir. -->
    <div v-else data-testid="imagem-vazia" :class="mobile ? 'sem-foto--linha' : 'vitrine vitrine--vazia'">
      <v-icon :icon="mdiPackageVariantClosed" :size="mobile ? 24 : 56" class="text-medium-emphasis" />
      <span class="text-body-2 text-medium-emphasis" :class="mobile ? 'me-auto' : 'mt-2'">Sem foto</span>
      <v-btn
        v-if="podeAdicionar"
        variant="tonal"
        color="primary"
        :prepend-icon="mdiImagePlusOutline"
        :class="{ 'mt-4': !mobile }"
        @click="$emit('adicionar')"
      >
        Adicionar foto
      </v-btn>
    </div>

    <v-dialog v-model="ampliada" :fullscreen="mobile" max-width="760">
      <v-card data-testid="foto-ampliada" class="d-flex flex-column">
        <v-toolbar density="compact" color="transparent">
          <v-toolbar-title class="text-body-1">{{ nome }}</v-toolbar-title>
          <v-btn :icon="mdiClose" aria-label="Fechar" @click="ampliada = false" />
        </v-toolbar>
        <div class="foto-ampliada">
          <v-img :src="endereco" :alt="`Foto de ${nome}`" max-height="78vh" class="foto-ampliada__imagem" />
        </div>
      </v-card>
    </v-dialog>
  </figure>
</template>

<style scoped>
.vitrine-produto {
  margin: 0;
}

/* Quadro quadrado: a foto de e-commerce já vem em fundo branco, então o quadro é sempre branco. */
.vitrine {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 16px;
  overflow: hidden;
}

.vitrine--foto {
  padding: 6%;
  background: #fff;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  cursor: zoom-in;
  transition: box-shadow 0.2s ease;
}
.vitrine--foto:hover {
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
}
.vitrine__imagem {
  width: 100%;
}

/* A lupa diz que a foto amplia, sem esconder o produto. */
.vitrine__lupa {
  position: absolute;
  right: 10px;
  bottom: 10px;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: #1f1f1f;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}

.vitrine--vazia {
  padding: 16px;
  text-align: center;
  background: rgba(var(--v-theme-on-surface), 0.04);
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.sem-foto--linha {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 4px 8px 4px 16px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

/* Em tela cheia (celular), o branco ocupa a tela toda e a foto fica no meio. */
.foto-ampliada {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  padding: 16px;
  background: #fff;
}
.foto-ampliada__imagem {
  width: 100%;
}
</style>
