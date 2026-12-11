<script setup lang="ts">
import { mdiArrowLeft } from '@mdi/js'

definePageMeta({ middleware: 'loja-selecionada' })

const { previa, resultado, historico, conflitos, mensagemErro, lojaNaoPropria, carregando, selecionarArquivo, carregarHistorico, confirmar, reiniciar } = useImportacao()

const arquivo = ref<File | File[] | null>(null)
const chaveInput = ref(0)

const podeConfirmar = computed(() => !!previa.value && !previa.value.jaImportado && previa.value.conflitos.length === 0 && conflitos.value.length === 0)

onMounted(() => {
  void carregarHistorico()
})

function aoEscolher(valor: File | File[] | null) {
  arquivo.value = valor
  void selecionarArquivo(Array.isArray(valor) ? valor[0] : valor)
}

function outroArquivo() {
  reiniciar()
  arquivo.value = null
  chaveInput.value++
}

/** '2026-09-19' → '19/09/2026'. */
function formatarDia(dia: string | null) {
  if (!dia) return '—'
  const [ano, mes, d] = dia.split('-')
  return `${d}/${mes}/${ano}`
}
</script>

<template>
  <div class="pagina-estreita">
    <v-btn variant="text" size="large" :prepend-icon="mdiArrowLeft" to="/estoque" class="mb-2">Estoque</v-btn>
    <h1 class="text-h5 font-weight-bold mb-4">Importar vendas</h1>

    <AlertaEstoque :mensagem="mensagemErro" :loja-nao-propria="lojaNaoPropria" @fechar="mensagemErro = ''" />

    <template v-if="resultado">
      <v-alert type="success" variant="tonal" class="mb-4" title="Importação concluída">
        {{ resultado.produtosCriados }} produtos criados, {{ resultado.produtosExistentes }} já existentes,
        {{ resultado.movimentos }} movimentos de venda e {{ resultado.coletas }} coletas de preço.
      </v-alert>
      <div class="d-flex flex-wrap ga-2 mb-6">
        <v-btn color="primary" size="large" to="/estoque">Ver estoque</v-btn>
        <v-btn variant="tonal" size="large" @click="outroArquivo">Importar outro arquivo</v-btn>
      </div>
    </template>

    <template v-else>
      <v-file-input
        :key="chaveInput"
        :model-value="arquivo"
        label="Arquivo de vendas (.json)"
        accept=".json,application/json"
        :loading="carregando && !previa"
        @update:model-value="aoEscolher"
      />
      <template v-if="previa">
        <ResumoImportacao :previa="previa" :conflitos-extras="conflitos" />
        <v-btn
          color="primary"
          size="x-large"
          block
          :loading="carregando"
          :disabled="!podeConfirmar"
          @click="confirmar"
        >
          Confirmar importação
        </v-btn>
      </template>
    </template>

    <h2 class="text-h6 mt-8 mb-2">Importações anteriores</h2>
    <p v-if="historico.length === 0" class="text-medium-emphasis">Nenhuma importação nesta loja.</p>
    <v-list v-else>
      <v-list-item
        v-for="item in historico"
        :key="item.id"
        :title="`${formatarDia(item.periodoInicio)} a ${formatarDia(item.periodoFim)}`"
        :subtitle="`${item.totalProdutos} produtos · ${item.totalVendas} vendas`"
      />
    </v-list>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
