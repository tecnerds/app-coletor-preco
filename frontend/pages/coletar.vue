<script setup lang="ts">
import { mdiBarcodeScan, mdiClose, mdiKeyboard, mdiStorefront, mdiWebcam } from '@mdi/js'
import type { DadosProduto, DadosPreco } from '~/composables/useColeta'

definePageMeta({ middleware: 'loja-selecionada' })

const { mobile } = useDisplay()
const route = useRoute()
const router = useRouter()
const { loja } = useLojaAtual()
const { etapa, ean, produto, erros, mensagemErro, buscarPorEan, cadastrarProduto, salvarPreco, reiniciar } = useColeta()

const leitorAberto = ref(false)
const digitandoNoCelular = ref(false)
const precoSalvo = ref(false)
const campoEan = ref<{ focar: () => void } | null>(null)

const manualVisivel = computed(() => !mobile.value || digitandoNoCelular.value || !!erros.value.ean)
const salvando = computed(() => etapa.value === 'salvando')
const mostrandoProdutoNovo = computed(() => etapa.value === 'produto_novo' || (salvando.value && !produto.value))
const mostrandoPreco = computed(() => !!produto.value && (etapa.value === 'produto_encontrado' || salvando.value))

onMounted(() => {
  // Vindo de /produtos: a query ?ean= inicia a busca e é limpa para não repetir ao recarregar.
  const eanDaRota = route.query.ean
  if (typeof eanDaRota !== 'string') return
  void buscarPorEan(eanDaRota)
  void router.replace({ query: {} })
})

function aoDetectar(codigo: string) {
  leitorAberto.value = false
  void buscarPorEan(codigo)
}

function aoUsarManual() {
  leitorAberto.value = false
  digitandoNoCelular.value = true
}

function fecharAlerta() {
  mensagemErro.value = ''
}

async function aoSalvarPreco(dados: DadosPreco) {
  if (!(await salvarPreco(dados))) return
  precoSalvo.value = true
  await nextTick()
  // No notebook o foco volta ao EAN para o próximo item; no celular a câmera só abre por toque.
  if (!mobile.value) campoEan.value?.focar()
}

function aoSalvarProduto(dados: DadosProduto) {
  void cadastrarProduto(dados)
}
</script>

<template>
  <div class="pagina-estreita">
    <div class="d-flex align-center ga-2 mb-4">
      <v-chip :prepend-icon="mdiStorefront" size="large" class="flex-shrink-1">
        {{ loja?.nome }}<template v-if="loja?.rede"> · {{ loja.rede }}</template>
      </v-chip>
      <v-btn variant="text" to="/loja">Trocar</v-btn>
    </div>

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
      <p class="text-medium-emphasis text-center">Buscando o produto...</p>
    </template>

    <template v-else-if="mostrandoPreco && produto">
      <CartaoProduto :produto="produto" />
      <FormularioPreco :erros="erros" :carregando="salvando" @salvar="aoSalvarPreco" />
      <div class="d-flex flex-wrap justify-space-between mt-4">
        <v-btn variant="text" :to="`/produtos/${produto.id}`">Ver preços nas lojas</v-btn>
        <v-btn variant="text" :disabled="salvando" @click="reiniciar">Outro produto</v-btn>
      </div>
    </template>

    <template v-else-if="mostrandoProdutoNovo">
      <v-alert type="warning" variant="tonal" class="mb-4">Produto não cadastrado</v-alert>
      <FormularioProduto :ean="ean" :erros="erros" :carregando="salvando" @salvar="aoSalvarProduto" @cancelar="reiniciar" />
    </template>

    <template v-else>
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
        @click="digitandoNoCelular = true"
      >
        Digitar o código
      </v-btn>

      <EanManual v-if="manualVisivel" ref="campoEan" autofocus :erro="erros.ean" @buscar="buscarPorEan" />
      <v-btn v-if="!mobile" variant="tonal" size="large" :prepend-icon="mdiWebcam" @click="leitorAberto = true">
        Usar webcam
      </v-btn>
    </template>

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

    <v-snackbar v-model="precoSalvo" :timeout="2500" color="success">
      Preço salvo
    </v-snackbar>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
