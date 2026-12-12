<script setup lang="ts">
import { mdiArrowLeft, mdiHistory } from '@mdi/js'

const { loja } = useLojaAtual()
const { itens, temMais, carregando, erro, carregar, carregarMais, filtrarPorLoja } = useHistorico()

const soLojaAtual = ref(false)

onMounted(carregar)

function alternarFiltro(ativo: boolean | null) {
  void filtrarPorLoja(ativo && loja.value ? loja.value.id : null)
}
</script>

<template>
  <div>
    <v-btn variant="text" :prepend-icon="mdiArrowLeft" to="/perfil" class="mb-2">Voltar</v-btn>
    <h1 class="text-h5 font-weight-bold mb-2">Minhas coletas</h1>

    <v-switch
      v-if="loja"
      v-model="soLojaAtual"
      label="Só a loja atual"
      color="primary"
      density="comfortable"
      hide-details
      class="mb-2"
      @update:model-value="alternarFiltro"
    />

    <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="carregar" />
    <v-skeleton-loader v-if="carregando && itens.length === 0" type="list-item-two-line@5" class="mb-4" aria-label="Carregando" />
    <v-progress-linear v-else-if="carregando" indeterminate class="mb-4" />

    <v-list v-if="itens.length > 0" lines="two" border rounded>
      <ItemColeta
        v-for="coleta in itens"
        :key="coleta.id"
        :coleta="coleta"
        @click="navigateTo(`/consultar?produto=${coleta.produtoId}`)"
      />
    </v-list>
    <EstadoVazio
      v-else-if="!carregando && !erro"
      :icone="mdiHistory"
      mensagem="Nenhuma coleta registrada"
      dica="Os preços que você coletar aparecem aqui."
    />

    <v-btn v-if="temMais" block size="large" variant="tonal" class="mt-4" :loading="carregando" @click="carregarMais">
      Carregar mais
    </v-btn>
  </div>
</template>
