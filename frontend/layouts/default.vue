<script setup lang="ts">
import { itensNavegacao } from '~/utils/navegacao'

const { mobile } = useDisplay()
const { usuario } = useAutenticacao()
const { loja } = useLojaAtual()
const { topo, base } = useAreaSegura()

const ALTURA_BARRA_TOPO = 48
const ALTURA_BARRA_INFERIOR = 56
</script>

<template>
  <v-app-bar flat border="b" :height="ALTURA_BARRA_TOPO + topo" class="layout-padrao__barra-topo">
    <v-app-bar-title>Coletor de Preço</v-app-bar-title>
  </v-app-bar>

  <v-navigation-drawer v-if="!mobile" permanent>
    <v-list nav>
      <v-list-item
        v-for="item in itensNavegacao"
        :key="item.para"
        :to="item.para"
        :prepend-icon="item.icone"
        :title="item.titulo"
        min-height="48"
      />
    </v-list>
    <template #append>
      <div class="layout-padrao__rodape pa-4 text-body-2">
        <div v-if="usuario" class="font-weight-medium text-truncate">{{ usuario.nome }}</div>
        <div v-if="loja" class="text-medium-emphasis text-truncate">Loja: {{ loja.nome }}</div>
      </div>
    </template>
  </v-navigation-drawer>

  <v-main>
    <v-container class="layout-padrao__conteudo">
      <slot />
    </v-container>
  </v-main>

  <v-bottom-navigation
    v-if="mobile"
    grow
    color="primary"
    :height="ALTURA_BARRA_INFERIOR + base"
    class="layout-padrao__barra-inferior"
  >
    <v-btn v-for="item in itensNavegacao" :key="item.para" :to="item.para" :prepend-icon="item.icone">
      {{ item.titulo }}
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.layout-padrao__conteudo {
  max-width: 1080px;
}
/* A altura (somada à safe-area) vem do JS para o v-main e o snackbar a respeitarem; o recuo visual vem do CSS. */
.layout-padrao__barra-topo {
  padding-top: env(safe-area-inset-top);
}
.layout-padrao__barra-inferior {
  padding-bottom: env(safe-area-inset-bottom);
}
/* O Vuetify impõe 80px de largura mínima por item: com 6 itens num iPhone (~390px) a barra rolava de lado
   e cortava as pontas. Aqui todos dividem a largura por igual e o rótulo vira "…" se não couber. */
.layout-padrao__barra-inferior :deep(.v-bottom-navigation__content > .v-btn) {
  flex: 1 1 0;
  min-width: 0;
  padding-inline: 2px;
  letter-spacing: 0;
}
.layout-padrao__barra-inferior :deep(.v-bottom-navigation__content > .v-btn .v-btn__content) {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
