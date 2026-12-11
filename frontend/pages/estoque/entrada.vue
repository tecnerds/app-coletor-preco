<script setup lang="ts">
import { mdiArrowLeft } from '@mdi/js'
import type { DadosEntrada } from '~/composables/useEntradaEstoque'

definePageMeta({ middleware: 'loja-selecionada' })

const { etapa, produto, saldo, resultados, erros, mensagemErro, lojaNaoPropria, buscarPorEan, buscarPorNome, selecionarProduto, salvarEntrada, reiniciar } = useEntradaEstoque()
const { mobile } = useDisplay()

const entradaSalva = ref(false)
const seletor = ref<{ focar: () => void } | null>(null)

const buscando = computed(() => etapa.value === 'buscando')
const salvando = computed(() => etapa.value === 'salvando')
const mostrandoFormulario = computed(() => !!produto.value && !!saldo.value && (etapa.value === 'produto_encontrado' || salvando.value))

async function aoSalvar(dados: DadosEntrada) {
  if (!(await salvarEntrada(dados))) return
  entradaSalva.value = true
  await nextTick()
  if (!mobile.value) seletor.value?.focar()
}
</script>

<template>
  <div class="pagina-estreita">
    <v-btn variant="text" size="large" :prepend-icon="mdiArrowLeft" to="/estoque" class="mb-2">Estoque</v-btn>
    <h1 class="text-h5 font-weight-bold mb-4">Entrada de estoque</h1>

    <AlertaEstoque :mensagem="mensagemErro" :loja-nao-propria="lojaNaoPropria" @fechar="mensagemErro = ''" />

    <template v-if="buscando">
      <v-progress-linear indeterminate class="mb-4" />
      <p class="text-medium-emphasis text-center">Buscando o produto...</p>
    </template>

    <template v-else-if="mostrandoFormulario && produto && saldo">
      <ResumoProdutoEstoque :produto="produto" :saldo="saldo" />
      <FormularioEntrada :erros="erros" :carregando="salvando" @salvar="aoSalvar" />
      <v-btn variant="text" size="large" class="mt-4" :disabled="salvando" @click="reiniciar">Outro produto</v-btn>
    </template>

    <SeletorProdutoEstoque
      v-else
      ref="seletor"
      :resultados="resultados"
      :erro-ean="erros.ean"
      @buscar-ean="buscarPorEan"
      @buscar-nome="buscarPorNome"
      @selecionar="selecionarProduto"
    />

    <v-snackbar v-model="entradaSalva" :timeout="2500" color="success">Entrada registrada</v-snackbar>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
