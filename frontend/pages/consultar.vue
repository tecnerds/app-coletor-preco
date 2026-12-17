<script setup lang="ts">
import {
  mdiArrowLeft,
  mdiBarcodeScan,
  mdiClose,
  mdiMagnify,
  mdiPackageVariantClosed,
  mdiStorefront,
  mdiTagOffOutline,
  mdiTagSearchOutline,
  mdiWebcam,
} from '@mdi/js'
import type { DadosProduto } from '~/composables/useCadastrarProduto'
import type { DadosPreco } from '~/composables/useRegistrarPreco'
import type { CadastroProduto, PrecoNaLoja, UltimoPreco } from '~/types/api'
import { eanValido } from '~/utils/ean'
import { enderecoImagem } from '~/utils/imagem'
import { formatarPreco } from '~/utils/preco'

definePageMeta({ middleware: 'loja-selecionada' })

const { mobile } = useDisplay()
const route = useRoute()
const router = useRouter()
const { loja, ehPropria } = useLojaAtual()
const {
  etapa,
  resultados,
  buscando,
  erroBusca,
  produto,
  codigoLoja,
  precoDaLoja,
  comparacao,
  carregandoPrecos,
  codigoNaoEncontrado,
  mensagemErro,
  pesquisar,
  consultarCodigo,
  abrir,
  abrirPorId,
  abrirCadastrado,
  registrarPrecoDaLoja,
  recarregarPrecos,
  voltar,
} = useConsultaPreco()
const { caixa, recarregar: recarregarCaixa } = useCaixaProduto(computed(() => produto.value?.id))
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
  aberto: registrandoPreco,
  salvando: salvandoPreco,
  erros: errosPreco,
  mensagemErro: erroPreco,
  confirmacao: confirmacaoPreco,
  abrir: abrirRegistroPreco,
  salvar: salvarPreco,
  confirmar: confirmarPreco,
  corrigir: corrigirPreco,
  desfazer: desfazerPreco,
  desfazendo: desfazendoPreco,
  erroDesfazer: erroDesfazerPreco,
} = useRegistrarPreco()
const {
  aberto: cadastrandoProduto,
  ean: eanNovo,
  salvando: salvandoProduto,
  erros: errosProduto,
  mensagemErro: erroProduto,
  abrir: abrirCadastroProduto,
  fechar: fecharCadastroProduto,
  salvar: salvarProduto,
} = useCadastrarProduto()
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
  salvo,
  desfazendo,
  erro: erroCadastro,
  carregarSituacao,
  limparSituacao,
  iniciar: iniciarCadastro,
  fotografar: fotografarParaCadastro,
  confirmarFoto,
  lerEan,
  lerDeNovo,
  alternarSugestao,
  salvar,
  desfazer,
  fechar: fecharCadastro,
} = useCompletarCadastro()

interface Aviso {
  texto: string
  cor: 'success' | 'info' | 'error'
  /** Oferece desfazer o que acabou de ser salvo. */
  desfazer?: 'cadastro' | 'preco'
}

const busca = ref('')
const campoBusca = ref<{ focus: () => void } | null>(null)
const formularioPreco = ref<{ focar: () => void } | null>(null)
const leitorAberto = ref(false)
const aviso = ref<Aviso | null>(null)
// Cada aviso novo recomeça a contagem do snackbar.
const numeroAviso = ref(0)
// A foto que achou o produto aberto: o assistente de cadastro a reaproveita, sem chamar a IA de novo.
// escolhido: o repositor tocou no produto em "É este produto?", o que já confirma a foto.
const identificacaoDoProduto = ref<{ id: number; produtoId: number; escolhido: boolean } | null>(null)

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
    // Desfazer vale só enquanto o produto salvo está aberto.
    if (aviso.value?.desfazer) aviso.value = null
    if (id === undefined) {
      limparImagem()
      limparSituacao()
      return
    }
    void carregarImagem(id)
    void carregarSituacao(id)
  },
)

// Situação do cadastro do produto aberto (a de um produto anterior não vale).
const cadastroAberto = computed(() =>
  situacao.value && situacao.value.produto.id === produto.value?.id ? situacao.value : null,
)
const pendencias = computed(() => cadastroAberto.value?.pendencias ?? [])
// No celular o produto aberto ocupa a tela: a busca sai (Voltar a traz) para a foto e o preço caberem sem rolar.
const buscaVisivel = computed(() => !(mobile.value && (etapa.value === 'abrindo' || etapa.value === 'produto')))

onMounted(() => {
  // No notebook o campo já abre em foco (leitor USB funciona como teclado); no celular não, para não abrir o teclado.
  if (!mobile.value) campoBusca.value?.focus()
  abrirPelaRota()
})

/** ?produto= vem de Minhas coletas; ?ean=, do endereço antigo da coleta. A query é limpa para não repetir ao recarregar. */
function abrirPelaRota() {
  const { produto: id, ean } = route.query
  if (typeof id === 'string' && /^\d+$/.test(id)) void abrirPorId(Number(id))
  else if (typeof ean === 'string') void consultarCodigo(ean)
  else return
  void router.replace({ query: {} })
}

function mostrarAviso(novo: Aviso) {
  numeroAviso.value++
  aviso.value = novo
}

const subtituloItem = (item: PrecoNaLoja) =>
  [item.codigo ? `Cód. ${item.codigo}` : null, item.produto.ean ? `EAN ${item.produto.ean}` : null].filter(Boolean).join(' · ')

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
  leitorAberto.value = false
  busca.value = ''
  voltar()
  const encontrada = await identificarPelaFoto(arquivo)
  const unico = encontrada?.resultado === 'encontrado' ? encontrada.produtos[0] : undefined
  if (encontrada && unico) abrirIdentificado(encontrada.id, unico, false)
}

function abrirIdentificado(id: number, item: PrecoNaLoja, escolhido: boolean) {
  identificacaoDoProduto.value = { id, produtoId: item.produto.id, escolhido }
  limparIdentificacao()
  void abrir(item)
}

function aoEscolherCandidato(item: PrecoNaLoja) {
  if (identificacao.value) abrirIdentificado(identificacao.value.id, item, true)
}

/** Nenhum candidato serviu: segue pela busca, já com o que a IA leu na embalagem. */
function aoRecusarCandidatos() {
  busca.value = buscaSugerida.value
}

function aoSalvarPreco(dados: DadosPreco) {
  const id = produto.value?.id
  if (id !== undefined) void concluirRegistro(id, salvarPreco(id, dados))
}

function aoConfirmarPreco() {
  const id = produto.value?.id
  if (id !== undefined) void concluirRegistro(id, confirmarPreco())
}

/** O preço digitado continua no formulário para ser corrigido. */
async function aoCorrigirPreco() {
  corrigirPreco()
  await nextTick()
  formularioPreco.value?.focar()
}

async function concluirRegistro(id: number, registro: Promise<UltimoPreco | null>) {
  const novo = await registro
  if (!novo) return
  if (produto.value?.id === id) {
    registrarPrecoDaLoja(novo)
    void recarregarCaixa()
  }
  mostrarAviso({ texto: 'Preço salvo', cor: 'success', desfazer: 'preco' })
}

async function aoDesfazerPreco() {
  if (await desfazerPreco()) {
    mostrarAviso({ texto: 'Preço desfeito', cor: 'info' })
    void recarregarPrecos()
    void recarregarCaixa()
  } else {
    mostrarAviso({ texto: erroDesfazerPreco.value, cor: 'error', desfazer: 'preco' })
  }
}

/** Produto cadastrado: abre na tela e já pede o preço. */
async function aoSalvarProduto(dados: DadosProduto) {
  const cadastrado = await salvarProduto(dados)
  if (!cadastrado) return
  void abrirCadastrado(cadastrado)
  abrirRegistroPreco()
}

function aoCompletarCadastro() {
  if (!produto.value) return
  const daFoto = identificacaoDoProduto.value?.produtoId === produto.value.id ? identificacaoDoProduto.value : null
  iniciarCadastro(produto.value.id, daFoto?.id ?? null, { fotoConfirmada: daFoto?.escolhido ?? false })
}

async function aoSalvarCadastro() {
  if (!(await salvar())) return
  atualizarProdutoAberto(salvo.value?.produto)
  mostrarAviso({ texto: 'Cadastro salvo', cor: 'success', desfazer: 'cadastro' })
}

async function aoDesfazerCadastro() {
  if (await desfazer()) {
    atualizarProdutoAberto(situacao.value?.produto)
    mostrarAviso({ texto: 'Alterações desfeitas', cor: 'info' })
  } else {
    mostrarAviso({ texto: erroCadastro.value, cor: 'error', desfazer: 'cadastro' })
  }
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
  if (!buscaVisivel.value) voltar()
  await nextTick()
  campoBusca.value?.focus()
}
</script>

<template>
  <div class="pagina-preco">
    <div class="d-flex align-center ga-1 mb-4">
      <h1 class="text-h5 font-weight-bold me-auto">Preço</h1>
      <v-chip :prepend-icon="mdiStorefront" class="loja-atual">
        <span class="text-truncate">{{ loja?.nome }}</span>
      </v-chip>
      <v-btn variant="text" to="/loja">Trocar</v-btn>
    </div>

    <div v-if="mobile" class="d-flex ga-2 mb-4">
      <v-btn
        color="primary"
        size="x-large"
        class="flex-1-1-0"
        :prepend-icon="mdiBarcodeScan"
        @click="leitorAberto = true"
      >
        Escanear
      </v-btn>
      <BotaoFotografarProduto
        rotulo="Fotografar"
        color="primary"
        variant="tonal"
        size="x-large"
        class="flex-1-1-0"
        :carregando="identificando"
        @foto="aoFotografar"
      />
    </div>

    <v-text-field
      v-if="buscaVisivel"
      ref="campoBusca"
      v-model="busca"
      label="Buscar produto"
      hint="Nome, código da loja ou EAN"
      persistent-hint
      :prepend-inner-icon="mdiMagnify"
      enterkeyhint="search"
      autocomplete="off"
      clearable
      hide-details
      class="mb-4"
      @keydown.enter="aoEnviar"
    />
    <div v-if="!mobile" class="d-flex flex-wrap ga-2 mb-4">
      <v-btn variant="tonal" :prepend-icon="mdiWebcam" @click="leitorAberto = true">Escanear código</v-btn>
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

      <v-list v-if="resultados.length > 0" lines="two" border rounded class="lista-produtos">
        <v-list-item
          v-for="item in resultados"
          :key="item.produto.id"
          :title="item.produto.nome"
          :subtitle="subtituloItem(item)"
          min-height="64"
          @click="abrir(item)"
        >
          <template #prepend>
            <div class="miniatura me-3" :class="{ 'miniatura--vazia': !item.imagem }">
              <v-img v-if="item.imagem" :src="enderecoImagem(item.imagem)" aspect-ratio="1" alt="" />
              <v-icon v-else :icon="mdiPackageVariantClosed" class="text-medium-emphasis" />
            </div>
          </template>
          <template #append>
            <div class="text-end ms-2">
              <div v-if="item.preco !== null" class="text-h6 font-weight-bold text-no-wrap">{{ formatarPreco(item.preco) }}</div>
              <div v-else class="text-body-2 text-medium-emphasis text-no-wrap">sem preço</div>
              <v-chip v-if="item.emPromocao" size="x-small" color="primary" variant="flat" label>Promoção</v-chip>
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
      <div class="produto" aria-busy="true">
        <v-skeleton-loader type="image" class="produto__foto esqueleto-foto" />
        <v-skeleton-loader type="heading, text, divider, heading, button" class="esqueleto-painel" />
      </div>
      <p class="d-sr-only" role="status">Consultando o preço...</p>
    </template>

    <template v-else-if="etapa === 'produto' && produto">
      <v-btn variant="text" :prepend-icon="mdiArrowLeft" class="mb-2 ms-n2" @click="voltar">Voltar</v-btn>
      <div class="produto">
        <div class="produto__foto">
          <ImagemProduto
            :imagem="imagem"
            :carregando="carregandoImagem"
            :nome="produto.nome"
            :pode-adicionar="pendencias.includes('imagem')"
            @adicionar="aoCompletarCadastro"
          />
        </div>
        <div class="produto__info">
          <CartaoPrecoLoja
            :produto="produto"
            :codigo="codigoLoja"
            :preco="precoDaLoja"
            :categoria="cadastroAberto?.produto.categoria"
            :subcategoria="cadastroAberto?.produto.subcategoria"
            :resumo="comparacao?.resumo ?? null"
            :caixa="caixa"
            :loja-propria="ehPropria"
          >
            <template #acoes>
              <v-btn color="primary" size="x-large" block @click="abrirRegistroPreco">Registrar preço</v-btn>
            </template>
          </CartaoPrecoLoja>
          <BotaoCompletarCadastro
            v-if="pendencias.length > 0"
            :pendencias="pendencias"
            class="mt-4"
            @completar="aoCompletarCadastro"
          />
        </div>
      </div>

      <v-progress-linear v-if="carregandoPrecos" indeterminate class="mt-6" />
      <ComparativoLojas v-if="comparacao" :comparacao="comparacao" class="mt-6" />
    </template>

    <v-alert v-else-if="etapa === 'nao_encontrado'" type="warning" variant="tonal" class="mb-4">
      <p class="font-weight-medium">Produto não encontrado (código {{ codigoNaoEncontrado }}).</p>
      <p>Fotografe a frente da embalagem para achar pelo nome, ou cadastre o produto.</p>
      <div class="d-flex flex-wrap ga-2 mt-2">
        <BotaoFotografarProduto
          rotulo="Fotografar a frente"
          color="primary"
          variant="flat"
          :carregando="identificando"
          @foto="aoFotografar"
        />
        <v-btn variant="text" @click="abrirCadastroProduto(codigoNaoEncontrado)">Cadastrar produto</v-btn>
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
          <BotaoFotografarProduto
            rotulo="Sem código? Fotografar o produto"
            variant="text"
            block
            class="mt-2"
            :carregando="identificando"
            @foto="aoFotografar"
          />
        </v-card-text>
      </v-card>
    </v-dialog>

    <FolhaAcao v-model="registrandoPreco" titulo="Registrar preço">
      <p v-if="produto" class="text-subtitle-1 font-weight-medium mb-3">{{ produto.nome }}</p>
      <v-alert v-if="erroPreco" type="error" variant="tonal" class="mb-3">{{ erroPreco }}</v-alert>
      <ConfirmacaoPreco
        v-if="confirmacaoPreco"
        :preco="confirmacaoPreco.preco"
        :referencia="confirmacaoPreco.referencia"
        :carregando="salvandoPreco"
        @corrigir="aoCorrigirPreco"
        @confirmar="aoConfirmarPreco"
      />
      <!-- v-show: na confirmação o formulário só some, guardando o preço digitado. -->
      <FormularioPreco
        v-if="registrandoPreco"
        v-show="!confirmacaoPreco"
        ref="formularioPreco"
        :erros="errosPreco"
        :carregando="salvandoPreco"
        @salvar="aoSalvarPreco"
      />
    </FolhaAcao>

    <FolhaAcao v-model="cadastrandoProduto" titulo="Cadastrar produto">
      <v-alert v-if="erroProduto" type="error" variant="tonal" class="mb-3">{{ erroProduto }}</v-alert>
      <FormularioProduto
        v-if="cadastrandoProduto"
        :ean="eanNovo"
        :erros="errosProduto"
        :carregando="salvandoProduto"
        @salvar="aoSalvarProduto"
        @cancelar="fecharCadastroProduto"
      />
    </FolhaAcao>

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
            :erro="erroCadastro"
            @foto="fotografarParaCadastro"
            @confirmar-foto="confirmarFoto"
            @ean="lerEan"
            @ler-de-novo="lerDeNovo"
            @alternar="alternarSugestao"
            @salvar="aoSalvarCadastro"
            @fechar="fecharCadastro"
          />
        </v-card-text>
      </v-card>
    </v-dialog>

    <v-snackbar
      :key="numeroAviso"
      :model-value="!!aviso"
      :timeout="aviso?.desfazer ? 8000 : 2500"
      :color="aviso?.cor"
      @update:model-value="(aberto: boolean) => { if (!aberto) aviso = null }"
    >
      {{ aviso?.texto }}
      <template v-if="aviso?.desfazer" #actions>
        <v-btn v-if="aviso.desfazer === 'preco'" variant="text" :loading="desfazendoPreco" @click="aoDesfazerPreco">Desfazer</v-btn>
        <v-btn v-else variant="text" :loading="desfazendo" @click="aoDesfazerCadastro">Desfazer</v-btn>
      </template>
    </v-snackbar>
  </div>
</template>

<style scoped>
.pagina-preco {
  max-width: 960px;
  margin-inline: auto;
}

/* Produto aberto: no celular, a foto vem antes e sem empurrar o preço para fora da tela; no notebook, lado a lado. */
.produto {
  display: grid;
  gap: 20px;
}
.produto__foto {
  width: min(100%, 34vh);
  min-width: 200px;
  margin-inline: auto;
}
.esqueleto-foto {
  aspect-ratio: 1;
  border-radius: 16px;
}
@media (min-width: 960px) {
  .produto {
    grid-template-columns: minmax(280px, 400px) minmax(0, 1fr);
    gap: 32px;
    align-items: start;
  }
  .produto__foto {
    position: sticky;
    top: 88px;
    width: 100%;
    margin: 0;
  }
}

/* Miniatura da busca: a foto inteira, sem cortar, no mesmo fundo branco da foto de e-commerce. */
.miniatura {
  display: grid;
  place-items: center;
  flex: none;
  width: 56px;
  height: 56px;
  padding: 4px;
  border-radius: 10px;
  overflow: hidden;
  background: #fff;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.miniatura .v-img {
  width: 100%;
}
.miniatura--vazia {
  background: rgba(var(--v-theme-on-surface), 0.04);
}
/* Nomes parecidos ("ACUCAR CRISTAL 2KG" e "5KG") só se distinguem pelo fim: até duas linhas, sem cortar no "…". */
.lista-produtos :deep(.v-list-item-title) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  white-space: normal;
  line-height: 1.35;
  /* Sem hifenizar marcas ("CO-AGRO"); palavra que não cabe na linha quebra onde der. */
  hyphens: manual;
  overflow-wrap: anywhere;
}
/* Nome de loja comprido encolhe com "…" em vez de empurrar o Trocar para fora da tela. */
.loja-atual {
  min-width: 0;
  max-width: 55%;
}
</style>
