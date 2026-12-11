<script setup lang="ts">
import { mdiArrowLeft, mdiBarcodeScan } from '@mdi/js'
import { PAGINA_INICIAL } from '~/utils/navegacao'

const route = useRoute()
const { produto, precos, carregando, naoEncontrado, erro, carregar } = useDetalheProduto()

onMounted(() => carregar(Number(route.params.id)))
</script>

<template>
  <div>
    <v-btn variant="text" :to="PAGINA_INICIAL" :prepend-icon="mdiArrowLeft" class="mb-2">Voltar</v-btn>

    <v-progress-linear v-if="carregando" indeterminate class="mb-4" />

    <v-alert v-if="naoEncontrado" type="warning" variant="tonal" class="mb-4">Produto não encontrado</v-alert>
    <v-alert v-else-if="erro" type="error" variant="tonal" class="mb-4">{{ erro }}</v-alert>

    <v-row v-if="produto">
      <v-col cols="12" md="5">
        <CartaoProduto :produto="produto" />
        <v-btn
          v-if="produto.ean"
          color="primary"
          size="large"
          block
          :prepend-icon="mdiBarcodeScan"
          :to="`/coletar?ean=${produto.ean}`"
        >
          Coletar preço deste produto
        </v-btn>
      </v-col>
      <v-col cols="12" md="7">
        <h2 class="text-h6 mb-2">Últimos preços por loja</h2>
        <CartaoUltimoPreco
          v-for="(ultimoPreco, indice) in precos"
          :key="ultimoPreco.lojaId"
          :ultimo-preco="ultimoPreco"
          :destaque="indice === 0"
        />
        <p v-if="precos.length === 0" class="text-medium-emphasis py-4">Sem coletas ainda</p>
      </v-col>
    </v-row>
  </div>
</template>
