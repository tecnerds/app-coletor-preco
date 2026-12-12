<script setup lang="ts">
import { mdiClose } from '@mdi/js'
import { VBottomSheet, VDialog } from 'vuetify/components'

/** Uma ação curta sobre a tela atual: no celular abre de baixo (perto do polegar); no notebook, como diálogo. */
defineProps<{ titulo: string }>()

const aberta = defineModel<boolean>({ required: true })
const { mobile } = useDisplay()
</script>

<template>
  <component :is="mobile ? VBottomSheet : VDialog" v-model="aberta" max-width="560">
    <v-card :rounded="mobile ? 't-lg' : undefined" class="folha-acao">
      <v-toolbar density="compact" color="transparent">
        <v-toolbar-title>{{ titulo }}</v-toolbar-title>
        <v-btn :icon="mdiClose" aria-label="Fechar" @click="aberta = false" />
      </v-toolbar>
      <v-card-text>
        <slot />
      </v-card-text>
    </v-card>
  </component>
</template>

<style scoped>
/* No iPhone, o conteúdo da folha não fica atrás da barra do sistema. */
.folha-acao {
  padding-bottom: env(safe-area-inset-bottom);
}
/* A folha já abre junto do polegar: o botão principal do formulário não precisa ficar colado no rodapé. */
.folha-acao :deep(.barra-acao) {
  position: static;
  margin-inline: 0;
  padding-inline: 0;
  background: transparent;
  border-top: 0;
}
</style>
