<script setup lang="ts">
import { mdiArrowLeft } from '@mdi/js'

definePageMeta({ middleware: 'loja-selecionada' })

const { etapa, produto, saldo, resultados, erros, mensagemErro, lojaNaoPropria, buscarPorEan, buscarPorNome, selecionarProduto, diferenca, salvarContagem, reiniciar } = useInventario()
const { mobile } = useDisplay()

const contagemSalva = ref(false)
const seletor = ref<{ focar: () => void } | null>(null)

const buscando = computed(() => etapa.value === 'buscando')
const salvando = computed(() => etapa.value === 'salvando')
const mostrandoContagem = computed(() => !!produto.value && !!saldo.value && (etapa.value === 'produto_encontrado' || salvando.value))

async function aoSalvar(quantidade: string) {
  if (!(await salvarContagem(quantidade))) return
  contagemSalva.value = true
  await nextTick()
  // No notebook o foco volta ao EAN para o próximo item; no celular a câmera só abre por toque.
  if (!mobile.value) seletor.value?.focar()
}
</script>

<template>
  <div class="pagina-estreita">
    <v-btn variant="text" size="large" :prepend-icon="mdiArrowLeft" to="/estoque" class="mb-2">Estoque</v-btn>
    <h1 class="text-h5 font-weight-bold mb-4">Inventário</h1>

    <AlertaEstoque :mensagem="mensagemErro" :loja-nao-propria="lojaNaoPropria" @fechar="mensagemErro = ''" />

    <template v-if="buscando">
      <v-progress-linear indeterminate class="mb-4" />
      <p class="text-medium-emphasis text-center">Buscando o produto...</p>
    </template>

    <template v-else-if="mostrandoContagem && produto && saldo">
      <ResumoProdutoEstoque :produto="produto" :saldo="saldo" />
      <FormularioContagem :erros="erros" :carregando="salvando" :diferenca="diferenca" @salvar="aoSalvar" />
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

    <v-snackbar v-model="contagemSalva" :timeout="2500" color="success">Contagem salva</v-snackbar>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
