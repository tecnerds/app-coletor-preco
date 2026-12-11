<script setup lang="ts">
import { mdiBarcodeScan, mdiClose, mdiKeyboard, mdiWebcam } from '@mdi/js'

const { mobile } = useDisplay()
const { loja } = useLojaAtual()
const { etapa, ean, produto, precos, erroEan, mensagemErro, consultar } = useConsultaPreco()

const leitorAberto = ref(false)
const digitandoNoCelular = ref(false)

const manualVisivel = computed(() => !mobile.value || digitandoNoCelular.value || !!erroEan.value)

function aoDetectar(codigo: string) {
  leitorAberto.value = false
  void consultar(codigo)
}

function aoUsarManual() {
  leitorAberto.value = false
  digitandoNoCelular.value = true
}

function fecharAlerta() {
  mensagemErro.value = ''
}
</script>

<template>
  <div class="pagina-estreita">
    <h1 class="text-h5 font-weight-bold mb-4">Consultar preço</h1>

    <!-- Os controles de leitura ficam sempre visíveis: o próximo código substitui o resultado. -->
    <v-btn
      v-if="mobile"
      color="primary"
      size="x-large"
      block
      :prepend-icon="mdiBarcodeScan"
      class="mb-4"
      @click="leitorAberto = true"
    >
      Escanear código
    </v-btn>
    <v-btn
      v-if="mobile && !digitandoNoCelular"
      variant="text"
      size="large"
      block
      :prepend-icon="mdiKeyboard"
      class="mb-4"
      @click="digitandoNoCelular = true"
    >
      Digitar o código
    </v-btn>

    <EanManual v-if="manualVisivel" autofocus :erro="erroEan" @buscar="consultar" />
    <v-btn v-if="!mobile" variant="tonal" size="large" :prepend-icon="mdiWebcam" class="mb-4" @click="leitorAberto = true">
      Usar webcam
    </v-btn>

    <v-alert
      :model-value="!!mensagemErro"
      type="error"
      variant="tonal"
      closable
      class="mb-4"
      @update:model-value="fecharAlerta"
    >
      {{ mensagemErro }}
    </v-alert>

    <template v-if="etapa === 'buscando'">
      <v-progress-linear indeterminate class="mb-4" />
      <p class="text-medium-emphasis text-center">Consultando o preço...</p>
    </template>

    <template v-else-if="etapa === 'encontrado' && produto">
      <CartaoProduto :produto="produto" />
      <h2 class="text-h6 mb-2">Preços por loja</h2>
      <CartaoUltimoPreco
        v-for="(ultimoPreco, indice) in precos"
        :key="ultimoPreco.lojaId"
        :ultimo-preco="ultimoPreco"
        :destaque="indice === 0"
        :atual="ultimoPreco.lojaId === loja?.id"
      />
      <p v-if="precos.length === 0" class="text-medium-emphasis py-4">Nenhum preço coletado ainda</p>
      <v-btn
        v-if="produto.ean"
        variant="tonal"
        size="large"
        block
        :prepend-icon="mdiBarcodeScan"
        class="mt-4"
        :to="`/coletar?ean=${produto.ean}`"
      >
        Coletar preço deste produto
      </v-btn>
    </template>

    <v-alert v-else-if="etapa === 'nao_cadastrado'" type="warning" variant="tonal" class="mb-4">
      <p>Produto não cadastrado (EAN {{ ean }})</p>
      <v-btn color="primary" class="mt-2" :to="`/coletar?ean=${ean}`">Cadastrar na coleta</v-btn>
    </v-alert>

    <v-dialog v-model="leitorAberto" :fullscreen="mobile" max-width="560">
      <v-card>
        <v-toolbar density="compact" color="transparent">
          <v-toolbar-title>Escanear código</v-toolbar-title>
          <v-btn :icon="mdiClose" aria-label="Fechar" @click="leitorAberto = false" />
        </v-toolbar>
        <v-card-text>
          <LeitorCodigoBarras v-if="leitorAberto" @detectado="aoDetectar" @usar-manual="aoUsarManual" />
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
