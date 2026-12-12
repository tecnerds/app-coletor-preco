<script setup lang="ts">
import { mdiArrowLeft, mdiFolderOpenOutline } from '@mdi/js'

definePageMeta({ middleware: 'loja-selecionada' })

const { previa, resultado, historico, conflitos, mensagemErro, lojaNaoPropria, carregando, selecionarArquivo, carregarHistorico, confirmar, reiniciar } = useImportacao()

const nfce = useImportacaoNfce({ aoImportar: carregarHistorico })
const conferencia = useConferenciaNfce()
const origem = ref<'json' | 'nfce'>('json')
const entradaPasta = ref<HTMLInputElement | null>(null)

const arquivo = ref<File | File[] | null>(null)
const chaveInput = ref(0)

const podeConfirmar = computed(() => !!previa.value && !previa.value.jaImportado && previa.value.conflitos.length === 0 && conflitos.value.length === 0)

const erroAtual = computed({
  get: () => (origem.value === 'nfce' ? nfce.mensagemErro.value : mensagemErro.value),
  set: (valor: string) => {
    if (origem.value === 'nfce') nfce.mensagemErro.value = valor
    else mensagemErro.value = valor
  },
})
const lojaNaoPropriaAtual = computed(() => (origem.value === 'nfce' ? nfce.lojaNaoPropria.value : lojaNaoPropria.value))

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

async function aoEscolherPasta(evento: Event) {
  const entrada = evento.target as HTMLInputElement
  const arquivos = Array.from(entrada.files ?? [])
  await nfce.selecionarPasta(arquivos)
  entrada.value = '' // permite escolher a mesma pasta de novo
}

function outraPasta() {
  nfce.reiniciar()
}

function plural(n: number, singular: string, pluralTexto: string) {
  return `${n} ${n === 1 ? singular : pluralTexto}`
}

const resumoResultadoNfce = computed(() => {
  const r = nfce.resultado.value
  if (!r) return ''
  return [
    plural(r.notas, 'nota importada', 'notas importadas'),
    plural(r.canceladas, 'cancelada', 'canceladas'),
    plural(r.cancelamentos, 'cancelamento', 'cancelamentos'),
    plural(r.produtosCriados, 'produto criado', 'produtos criados'),
    plural(r.movimentos, 'movimento', 'movimentos'),
    plural(r.coletas, 'preço gravado', 'preços gravados'),
    plural(r.eansRecuperados, 'EAN recuperado', 'EANs recuperados'),
    plural(r.ncmsPreenchidos, 'NCM preenchido', 'NCMs preenchidos'),
  ].join(', ')
})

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

    <AlertaEstoque :mensagem="erroAtual" :loja-nao-propria="lojaNaoPropriaAtual" @fechar="erroAtual = ''" />

    <!-- Linha só do seletor; o rótulo da NFC-e encurta no celular para os dois botões caberem numa linha. -->
    <v-btn-toggle
      v-model="origem"
      mandatory
      color="primary"
      variant="outlined"
      divided
      role="group"
      aria-label="Origem das vendas"
      class="d-flex mb-4"
    >
      <v-btn value="json" size="large" class="flex-grow-1">Arquivo JSON</v-btn>
      <v-btn value="nfce" size="large" class="flex-grow-1">
        <span class="d-sm-none">XML da NFC-e</span>
        <span class="d-none d-sm-inline">Pasta de XML da NFC-e (Alterdata)</span>
      </v-btn>
    </v-btn-toggle>

    <template v-if="origem === 'nfce'">
      <template v-if="nfce.resultado.value">
        <v-alert type="success" variant="tonal" class="mb-4" title="Importação concluída">
          {{ resumoResultadoNfce }}.
        </v-alert>
        <div class="d-flex flex-wrap ga-2 mb-6">
          <v-btn color="primary" size="large" to="/estoque">Ver estoque</v-btn>
          <v-btn variant="tonal" size="large" @click="outraPasta">Importar outra pasta</v-btn>
        </div>
      </template>

      <template v-else>
        <input
          ref="entradaPasta"
          type="file"
          webkitdirectory
          multiple
          class="d-none"
          @change="aoEscolherPasta"
        />
        <v-btn
          variant="tonal"
          size="large"
          class="mb-2"
          :prepend-icon="mdiFolderOpenOutline"
          :loading="nfce.carregando.value"
          @click="entradaPasta?.click()"
        >
          Escolher pasta
        </v-btn>
        <p v-if="nfce.totalXml.value > 0" class="mb-4">
          {{ plural(nfce.totalXml.value, 'arquivo XML lido', 'arquivos XML lidos') }}
        </p>
        <v-progress-linear v-if="nfce.carregando.value || nfce.importando.value" indeterminate class="mb-4" />
        <template v-if="nfce.previa.value">
          <ResumoNfce :previa="nfce.previa.value" />
          <v-btn
            color="primary"
            size="x-large"
            block
            :disabled="!nfce.podeImportar.value || nfce.importando.value"
            @click="nfce.importar"
          >
            Importar
          </v-btn>
        </template>
      </template>

      <v-divider class="my-6" />
      <h2 class="text-h6 mb-2">Conferir com o relatório do Gerenciador de XML (.xls)</h2>
      <p class="text-body-2 text-medium-emphasis mb-3">
        Envie a planilha do Gerenciador de XML para ver quais notas ainda não foram importadas nesta loja.
      </p>
      <AlertaEstoque
        :mensagem="conferencia.mensagemErro.value"
        :loja-nao-propria="conferencia.lojaNaoPropria.value"
        @fechar="conferencia.mensagemErro.value = ''"
      />
      <v-file-input
        label="Planilha do relatório (.xls)"
        accept=".xls,application/vnd.ms-excel"
        :loading="conferencia.carregando.value"
        @update:model-value="(valor: File | File[] | null) => conferencia.conferir(Array.isArray(valor) ? valor[0] : valor)"
      />
      <ConferenciaNfce
        v-if="conferencia.resultado.value"
        :conferencia="conferencia.resultado.value"
        :copiado="conferencia.copiado.value"
        :copia-falhou="conferencia.copiaFalhou.value"
        @copiar-chaves="conferencia.copiarChaves"
      />
    </template>

    <template v-else-if="resultado">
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
