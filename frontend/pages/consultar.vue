<script setup lang="ts">
import {
  mdiArrowLeft,
  mdiBarcodeScan,
  mdiClose,
  mdiMagnify,
  mdiPackageVariantClosed,
  mdiTagOffOutline,
  mdiTagSearchOutline,
  mdiWebcam,
} from '@mdi/js'
import type { CadastroProduto, PrecoNaLoja } from '~/types/api'
import { eanValido } from '~/utils/ean'
import { enderecoImagem } from '~/utils/imagem'
import { formatarPreco } from '~/utils/preco'

definePageMeta({ middleware: 'loja-selecionada' })

const { mobile } = useDisplay()
const { loja } = useLojaAtual()
const {
  etapa,
  resultados,
  buscando,
  erroBusca,
  produto,
  codigoLoja,
  precoDaLoja,
  outrasLojas,
  menorPreco,
  carregandoPrecos,
  codigoNaoEncontrado,
  mensagemErro,
  pesquisar,
  consultarCodigo,
  abrir,
  voltar,
} = useConsultaPreco()
const { imagem, carregando: carregandoImagem, carregar: carregarImagem, limpar: limparImagem } = useImagemProduto()
const {
  identificando,
  identificacao,
  erro: erroIdentificacao,
  buscaSugerida,
  fotografar: identificarPelaFoto,
  limpar: limparIdentificacao,
} = useIdentificacao()
const {
  situacao,
  aberto: assistenteAberto,
  passo,
  identificacaoId,
  aviso: avisoCadastro,
  fotografando,
  imagemPrevia,
  preparandoImagem,
  erroImagem,
  ean: eanLido,
  previa,
  conferindo,
  recusados,
  salvando,
  resultado,
  desfazendo,
  erro: erroCadastro,
  carregarSituacao,
  limparSituacao,
  iniciar: iniciarCadastro,
  fotografar: fotografarParaCadastro,
  confirmarFoto,
  lerEan,
  lerDeNovo,
  confirmarCodigo,
  alternarSugestao,
  salvar,
  desfazer,
  fechar: fecharCadastro,
} = useCompletarCadastro()

const busca = ref('')
const campoBusca = ref<{ focus: () => void } | null>(null)
const leitorAberto = ref(false)
// A foto que achou o produto aberto: o assistente de cadastro a reaproveita, sem chamar a IA de novo.
const identificacaoDoProduto = ref<{ id: number; produtoId: number } | null>(null)

watch(busca, (texto) => {
  // Digitar uma busca substitui o resultado da foto.
  if (texto?.trim()) limparIdentificacao()
  pesquisar(texto ?? '')
})
// A foto e a situação do cadastro acompanham o produto aberto.
watch(
  () => produto.value?.id,
  (id) => {
    if (identificacaoDoProduto.value?.produtoId !== id) identificacaoDoProduto.value = null
    if (id === undefined) {
      limparImagem()
      limparSituacao()
      return
    }
    void carregarImagem(id)
    void carregarSituacao(id)
  },
)

const pendencias = computed(() =>
  situacao.value && situacao.value.produto.id === produto.value?.id ? situacao.value.pendencias : [],
)

// No notebook o campo já abre em foco (leitor USB funciona como teclado); no celular não, para não abrir o teclado.
onMounted(() => {
  if (!mobile.value) campoBusca.value?.focus()
})

const subtituloItem = (item: PrecoNaLoja) =>
  [item.codigo ? `Cód. ${item.codigo}` : null, item.produto.ean ? `EAN ${item.produto.ean}` : null].filter(Boolean).join(' · ')
const ehMenorPreco = (valor: string | undefined) => menorPreco.value !== null && valor === menorPreco.value

// Enter com código de barras (digitado ou do leitor USB) abre o produto e limpa o campo para o próximo.
function aoEnviar() {
  const texto = busca.value.trim()
  if (!eanValido(texto)) return
  void consultarCodigo(texto)
  busca.value = ''
}

function aoDetectar(codigo: string) {
  leitorAberto.value = false
  void consultarCodigo(codigo)
}

/** Foto da frente: a API acha o produto pelo EAN impresso, pelo código da etiqueta ou pelo nome. */
async function aoFotografar(arquivo: File) {
  busca.value = ''
  voltar()
  const encontrada = await identificarPelaFoto(arquivo)
  const unico = encontrada?.resultado === 'encontrado' ? encontrada.produtos[0] : undefined
  if (encontrada && unico) abrirIdentificado(encontrada.id, unico)
}

function abrirIdentificado(id: number, item: PrecoNaLoja) {
  identificacaoDoProduto.value = { id, produtoId: item.produto.id }
  limparIdentificacao()
  void abrir(item)
}

function aoEscolherCandidato(item: PrecoNaLoja) {
  if (identificacao.value) abrirIdentificado(identificacao.value.id, item)
}

/** Nenhum candidato serviu: segue pela busca, já com o que a IA leu na embalagem. */
function aoRecusarCandidatos() {
  busca.value = buscaSugerida.value
}

function aoCompletarCadastro() {
  if (!produto.value) return
  const daFoto = identificacaoDoProduto.value?.produtoId === produto.value.id ? identificacaoDoProduto.value.id : null
  iniciarCadastro(produto.value.id, daFoto)
}

async function aoSalvarCadastro() {
  await salvar()
  if (passo.value === 'concluido') atualizarProdutoAberto(resultado.value?.produto)
}

async function aoDesfazerCadastro() {
  await desfazer()
  if (passo.value === 'desfeito') atualizarProdutoAberto(situacao.value?.produto)
}

/** O EAN, a marca e a foto gravados (ou desfeitos) já aparecem no produto aberto. */
function atualizarProdutoAberto(cadastro: CadastroProduto | undefined) {
  const atual = produto.value
  if (!atual || !cadastro || cadastro.id !== atual.id) return
  produto.value = { ...atual, ean: cadastro.ean, marca: cadastro.marca }
  void carregarImagem(atual.id)
}

async function aoUsarManual() {
  leitorAberto.value = false
  await nextTick()
  campoBusca.value?.focus()
}
</script>

<template>
  <div class="pagina-estreita">
    <div class="mb-4">
      <h1 class="text-h5 font-weight-bold">Preço</h1>
      <p class="text-body-2 text-medium-emphasis">Loja: {{ loja?.nome }}</p>
    </div>

    <v-btn
      v-if="mobile"
      color="primary"
      size="x-large"
      block
      :prepend-icon="mdiBarcodeScan"
      class="mb-4"
      @click="leitorAberto = true"
    >
      Escanear código de barras
    </v-btn>
    <BotaoFotografarProduto
      v-if="mobile"
      variant="tonal"
      size="large"
      block
      class="mb-4"
      :carregando="identificando"
      @foto="aoFotografar"
    />

    <v-text-field
      ref="campoBusca"
      v-model="busca"
      label="Nome, código ou código de barras"
      :prepend-inner-icon="mdiMagnify"
      enterkeyhint="search"
      autocomplete="off"
      clearable
      hide-details
      class="mb-4"
      @keydown.enter="aoEnviar"
    />
    <div v-if="!mobile" class="d-flex flex-wrap ga-2 mb-4">
      <v-btn variant="tonal" :prepend-icon="mdiWebcam" @click="leitorAberto = true">Usar webcam</v-btn>
      <BotaoFotografarProduto variant="tonal" :carregando="identificando" @foto="aoFotografar" />
    </div>

    <v-alert
      :model-value="!!mensagemErro"
      type="error"
      variant="tonal"
      closable
      class="mb-4"
      @update:model-value="mensagemErro = ''"
    >
      {{ mensagemErro }}
    </v-alert>

    <template v-if="etapa === 'lista' && (identificando || erroIdentificacao || identificacao)">
      <template v-if="identificando">
        <v-progress-linear indeterminate class="mb-4" />
        <p class="text-medium-emphasis text-center">Identificando o produto pela foto...</p>
      </template>
      <v-alert v-else-if="erroIdentificacao" type="error" variant="tonal" class="mb-4">{{ erroIdentificacao }}</v-alert>
      <ListaCandidatos
        v-else-if="identificacao?.resultado === 'candidatos'"
        :produtos="identificacao.produtos"
        @escolher="aoEscolherCandidato"
        @nenhum="aoRecusarCandidatos"
      />
      <v-alert v-else-if="identificacao?.resultado === 'nao_encontrado'" type="warning" variant="tonal" class="mb-4">
        <p class="font-weight-medium">Não achei este produto pela foto.</p>
        <p v-if="identificacao.aviso">{{ identificacao.aviso }}</p>
        <p v-else-if="identificacao.leitura?.nome">Li na embalagem: {{ identificacao.leitura.nome }}.</p>
        <p>Busque pelo nome ou escaneie o código de barras.</p>
      </v-alert>
    </template>

    <template v-else-if="etapa === 'lista'">
      <AlertaErro v-if="erroBusca" :mensagem="erroBusca" @tentar-novamente="pesquisar(busca ?? '')" />
      <v-progress-linear v-if="buscando" indeterminate class="mb-4" />

      <v-list v-if="resultados.length > 0" lines="two" border rounded>
        <v-list-item
          v-for="item in resultados"
          :key="item.produto.id"
          :title="item.produto.nome"
          :subtitle="subtituloItem(item)"
          min-height="64"
          @click="abrir(item)"
        >
          <template #prepend>
            <v-avatar size="48" rounded color="surface-variant" class="me-3">
              <v-img v-if="item.imagem" :src="enderecoImagem(item.imagem)" cover alt="" />
              <v-icon v-else :icon="mdiPackageVariantClosed" />
            </v-avatar>
          </template>
          <template #append>
            <div class="text-end ms-2">
              <div v-if="item.preco !== null" class="text-h6 font-weight-bold text-no-wrap">{{ formatarPreco(item.preco) }}</div>
              <div v-else class="text-body-2 text-medium-emphasis text-no-wrap">sem preço</div>
              <v-chip v-if="item.emPromocao" size="x-small" color="warning" label>Promoção</v-chip>
            </div>
          </template>
        </v-list-item>
      </v-list>
      <EstadoVazio
        v-else-if="busca?.trim() && !buscando && !erroBusca"
        :icone="mdiTagOffOutline"
        mensagem="Nenhum produto encontrado"
        dica="Confira o nome ou use o código da etiqueta."
      />
      <EstadoVazio
        v-else-if="!busca?.trim()"
        :icone="mdiTagSearchOutline"
        mensagem="Escaneie ou digite o nome do produto"
        dica="Também dá para buscar pelo código da etiqueta."
      />
    </template>

    <template v-else-if="etapa === 'abrindo'">
      <v-progress-linear indeterminate class="mb-4" />
      <p class="text-medium-emphasis text-center">Consultando o preço...</p>
    </template>

    <template v-else-if="etapa === 'produto' && produto">
      <v-btn variant="text" :prepend-icon="mdiArrowLeft" class="mb-2" @click="voltar">Voltar</v-btn>
      <ImagemProduto :imagem="imagem" :carregando="carregandoImagem" />
      <CartaoCadastroIncompleto v-if="pendencias.length > 0" :pendencias="pendencias" @completar="aoCompletarCadastro" />
      <CartaoPrecoLoja
        :produto="produto"
        :codigo="codigoLoja"
        :preco="precoDaLoja"
        :menor-preco="ehMenorPreco(precoDaLoja?.preco)"
      />

      <v-progress-linear v-if="carregandoPrecos" indeterminate class="mb-4" />
      <template v-if="outrasLojas.length > 0">
        <h2 class="text-subtitle-1 font-weight-medium mb-2">Outras lojas</h2>
        <CartaoUltimoPreco
          v-for="ultimoPreco in outrasLojas"
          :key="ultimoPreco.lojaId"
          :ultimo-preco="ultimoPreco"
          :destaque="ehMenorPreco(ultimoPreco.preco)"
        />
      </template>

      <v-btn
        v-if="produto.ean"
        variant="text"
        :prepend-icon="mdiBarcodeScan"
        class="mt-2"
        :to="`/coletar?ean=${produto.ean}`"
      >
        Atualizar preço
      </v-btn>
    </template>

    <v-alert v-else-if="etapa === 'nao_encontrado'" type="warning" variant="tonal" class="mb-4">
      <p>Produto não encontrado (código {{ codigoNaoEncontrado }}).</p>
      <p>Busque pelo nome do produto ou fotografe a frente da embalagem.</p>
      <div class="d-flex flex-wrap ga-2 mt-2">
        <BotaoFotografarProduto
          rotulo="Fotografar a frente"
          color="primary"
          variant="flat"
          :carregando="identificando"
          @foto="aoFotografar"
        />
        <v-btn variant="text" :to="`/coletar?ean=${codigoNaoEncontrado}`">Cadastrar na coleta</v-btn>
      </div>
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

    <v-dialog v-model="assistenteAberto" :fullscreen="mobile" max-width="560" persistent>
      <v-card>
        <v-toolbar density="compact" color="transparent">
          <v-toolbar-title>Completar cadastro</v-toolbar-title>
          <v-btn :icon="mdiClose" aria-label="Fechar" @click="fecharCadastro" />
        </v-toolbar>
        <v-card-text>
          <AssistenteCadastro
            v-if="assistenteAberto"
            :passo="passo"
            :nome-produto="produto?.nome ?? ''"
            :tem-foto="identificacaoId !== null"
            :fotografando="fotografando"
            :aviso="avisoCadastro"
            :imagem-previa="imagemPrevia"
            :preparando-imagem="preparandoImagem"
            :erro-imagem="erroImagem"
            :ean="eanLido"
            :previa="previa"
            :conferindo="conferindo"
            :recusados="recusados"
            :salvando="salvando"
            :alteracoes-salvas="resultado?.alteracoes ?? []"
            :desfazendo="desfazendo"
            :erro="erroCadastro"
            @foto="fotografarParaCadastro"
            @confirmar-foto="confirmarFoto"
            @ean="lerEan"
            @ler-de-novo="lerDeNovo"
            @confirmar-codigo="confirmarCodigo"
            @alternar="alternarSugestao"
            @salvar="aoSalvarCadastro"
            @desfazer="aoDesfazerCadastro"
            @fechar="fecharCadastro"
          />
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
