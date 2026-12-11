<script setup lang="ts">
import { mdiAccountCircle, mdiStorefront } from '@mdi/js'

const { mobile } = useDisplay()
const { usuario, carregarPerfil, sair } = useAutenticacao()
const { loja } = useLojaAtual()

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
