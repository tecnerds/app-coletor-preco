<script setup lang="ts">
import { mdiAccountCircle, mdiAccountGroup, mdiChevronRight, mdiHistory, mdiStorefront } from '@mdi/js'

const { mobile } = useDisplay()
const { usuario, ehAdmin, carregarPerfil, sair } = useAutenticacao()
const { loja, ehPropria } = useLojaAtual()
const { marcando, erro: erroLoja, marcar } = useLojaPropria()

onMounted(() => {
  if (!usuario.value) void carregarPerfil()
})
</script>

<template>
  <div class="pagina-estreita">
    <h1 class="text-h5 font-weight-bold mb-4">Perfil</h1>

    <v-list border rounded class="mb-4">
      <v-list-item
        :prepend-icon="mdiAccountCircle"
        :title="usuario?.nome ?? ''"
        :subtitle="usuario?.email ?? ''"
        min-height="64"
      />
      <v-list-item :prepend-icon="mdiStorefront" title="Loja atual" min-height="64">
        <template #subtitle>
          <template v-if="loja">{{ loja.nome }}<template v-if="loja.rede"> · {{ loja.rede }}</template></template>
          <template v-else>Nenhuma loja escolhida</template>
        </template>
        <template v-if="loja" #append>
          <v-btn variant="text" to="/loja">Trocar</v-btn>
        </template>
      </v-list-item>
      <v-list-item v-if="loja" min-height="56">
        <p v-if="ehPropria" class="text-body-2 text-medium-emphasis">Loja própria: com estoque.</p>
        <template v-else>
          <p class="text-body-2 text-medium-emphasis mb-2">É uma loja sua? Marque para usar o estoque.</p>
          <v-btn variant="tonal" :block="mobile" :loading="marcando" @click="marcar">Marcar como loja própria</v-btn>
          <v-alert v-if="erroLoja" type="error" variant="tonal" density="compact" class="mt-2">{{ erroLoja }}</v-alert>
        </template>
      </v-list-item>
      <v-list-item
        :prepend-icon="mdiHistory"
        :append-icon="mdiChevronRight"
        title="Minhas coletas"
        subtitle="Os preços que você registrou"
        to="/historico"
        min-height="64"
      />
      <v-list-item
        v-if="ehAdmin"
        :prepend-icon="mdiAccountGroup"
        :append-icon="mdiChevronRight"
        title="Usuários"
        subtitle="Criar e desativar contas da equipe"
        to="/usuarios"
        min-height="64"
      />
    </v-list>

    <v-btn color="error" variant="tonal" size="large" :block="mobile" @click="sair">Sair</v-btn>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
