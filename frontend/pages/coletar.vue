<script setup lang="ts">
import {
  mdiBarcodeScan,
  mdiCheckCircleOutline,
  mdiClose,
  mdiFormatListChecks,
  mdiMapMarkerQuestionOutline,
  mdiTune,
} from '@mdi/js'
import type { DadosPreco } from '~/composables/useRegistrarPreco'
import type { ItemListaColeta, SituacaoColeta, UltimoPreco } from '~/types/api'
import { formatarIdade } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

definePageMeta({
  middleware: [
    'loja-selecionada',
    // Endereço antigo de registrar preço: com ?ean=, quem abre o produto é a tela Preço.
    (para) => {
      const { ean } = para.query
      if (typeof ean === 'string') return navigateTo({ path: '/consultar', query: { ean } })
    },
  ],
})

const { mobile } = useDisplay()
const { usuario, ehAdmin, carregarPerfil } = useAutenticacao()
const {
  itens,
  resumo,
  filtro,
  visiveis,
  carregando,
  carregada,
  erro,
  ocupado: marcando,
  erroAcao: erroMarcacao,
  carregar,
  marcarNaoEncontrado,
  desmarcarNaoEncontrado,
  limparErroAcao,
} = useListaColeta()
const {
  registro,
  cadastro,
  emColeta,
  escaneando,
  leitorAberto,
  leitura,
  erroLeitura,
  ultimoCodigo,
  escanear,
  continuar,
  lerCodigo,
  abrirItem,
  cadastrar,
  salvarCadastro,
  salvar,
  confirmar,
} = useColetaContinua(itens)
const {
  aberto: registrando,
  salvando,
  erros: errosPreco,
  mensagemErro: erroPreco,
  confirmacao,
  corrigir,
  desfazer,
  desfazendo,
  erroDesfazer,
  fechar: fecharRegistro,
} = registro
const { aberto: cadastrando, ean: eanNovo, salvando: salvandoProduto, erros: errosProduto, mensagemErro: erroProduto } = cadastro
const {
  ajustes,
  resultados: produtosAchados,
  ocupado: ajustando,
  erro: erroAjuste,
  carregar: carregarAjustes,
  ajustar,
  remover,
  pesquisar,
  limparErro: limparErroAjuste,
} = useAjustesLista()

interface Aviso {
  texto: string
  cor: 'success' | 'info' | 'error'
  /** Desfaz o que o aviso conta. */
  desfazer?: () => void
}

const aviso = ref<Aviso | null>(null)
// Cada aviso novo recomeça a contagem do snackbar.
const numeroAviso = ref(0)
/** Quem prefere digitar (ou usa leitor USB) continua digitando de um produto para o outro. */
const digitando = ref(false)
const ajustesAbertos = ref(false)

const VAZIOS: Record<SituacaoColeta, { mensagem: string; dica: string; icone: string }> = {
  pendente: {
    mensagem: 'Nada pendente nesta loja',
    dica: 'Cada preço volta para cá 7 dias depois de coletado.',
    icone: mdiCheckCircleOutline,
  },
  em_dia: {
    mensagem: 'Nenhum preço em dia ainda',
    dica: 'Os preços coletados nos últimos 7 dias aparecem aqui.',
    icone: mdiFormatListChecks,
  },
  nao_encontrado: {
    mensagem: 'Nenhum produto marcado como não encontrado',
    dica: 'Eles voltam para os pendentes depois de 7 dias.',
    icone: mdiMapMarkerQuestionOutline,
  },
}

onMounted(() => {
  void carregar()
  // Sem o perfil (página recarregada), a lista funciona igual; só faltam as opções do administrador.
  if (!usuario.value) carregarPerfil().catch(() => {})
})

watch(registrando, (aberto) => {
  if (!aberto) return
  limparErroAcao()
  limparErroAjuste()
  // O aviso do produto anterior não pode cobrir o botão Salvar deste.
  aviso.value = null
})

/** O preço do caixa é identificado: ele não deixa o item em dia, porque a visita confere a gôndola. */
function subtituloItem({ codigo, coletadoEm, origem }: ItemListaColeta) {
  const idade = coletadoEm && formatarIdade(coletadoEm)
  return [codigo && `Cód. ${codigo}`, idade && (origem === 'manual' ? idade : `no caixa ${idade}`)].filter(Boolean).join(' · ')
}

function mostrarAviso(novo: Aviso) {
  numeroAviso.value++
  aviso.value = novo
}

function concluir(novo: UltimoPreco | null) {
  if (!novo) return
  mostrarAviso({ texto: `Preço salvo: ${formatarPreco(novo.preco)}`, cor: 'success', desfazer: aoDesfazerPreco })
  void carregar()
}

const aoSalvar = async (dados: DadosPreco) => concluir(await salvar(dados))
const aoConfirmar = async () => concluir(await confirmar())

async function aoDesfazerPreco() {
  if (!(await desfazer())) {
    mostrarAviso({ texto: erroDesfazer.value, cor: 'error', desfazer: aoDesfazerPreco })
    return
  }
  mostrarAviso({ texto: 'Preço desfeito', cor: 'info' })
  void carregar()
}

async function aoNaoAchar() {
  const produto = emColeta.value
  if (!produto || !(await marcarNaoEncontrado(produto.id))) return
  fecharRegistro()
  mostrarAviso({ texto: 'Fora dos pendentes por 7 dias', cor: 'info', desfazer: () => void aoAchar(produto.id) })
}

async function aoAchar(produtoId: number) {
  if (await desmarcarNaoEncontrado(produtoId)) mostrarAviso({ texto: 'Voltou para os pendentes', cor: 'info' })
  else mostrarAviso({ texto: erroMarcacao.value, cor: 'error', desfazer: () => void aoAchar(produtoId) })
}

async function aoTirar() {
  const produto = emColeta.value
  if (!produto || !(await ajustar(produto.id, 'tirar'))) return
  fecharRegistro()
  mostrarAviso({ texto: `${produto.nome} saiu da lista de todas as lojas`, cor: 'info' })
  void carregar()
}

function abrirAjustes() {
  ajustesAbertos.value = true
  void carregarAjustes()
}

async function aoIncluir(produtoId: number) {
  if (await ajustar(produtoId, 'incluir')) void carregar()
}

async function aoRemoverAjuste(produtoId: number) {
  if (await remover(produtoId)) void carregar()
}
</script>

<template>
  <div class="pagina-coleta">
    <CabecalhoLoja titulo="Coleta" />

    <v-btn color="primary" size="x-large" :block="mobile" :prepend-icon="mdiBarcodeScan" class="mb-4" @click="escanear">
      Escanear
    </v-btn>

    <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="carregar" />
    <v-skeleton-loader
      v-if="carregando && !carregada"
      type="list-item-avatar-two-line@6"
      aria-label="Carregando"
    />

    <template v-if="carregada">
      <div class="d-flex align-center ga-2">
        <p v-if="resumo.total > 0" class="text-body-1 font-weight-medium me-auto">
          {{ resumo.emDia }} de {{ resumo.total }} em dia
        </p>
        <v-btn v-if="ehAdmin" variant="text" :prepend-icon="mdiTune" class="ms-auto" @click="abrirAjustes">Ajustar lista</v-btn>
      </div>

      <template v-if="resumo.total > 0">
        <v-progress-linear
          :model-value="(resumo.emDia / resumo.total) * 100"
          color="success"
          height="8"
          rounded
          class="my-2"
          aria-hidden="true"
        />
        <v-chip-group v-model="filtro" mandatory selected-class="text-primary" class="mb-2">
          <v-chip value="pendente">Pendentes {{ resumo.pendentes }}</v-chip>
          <v-chip value="em_dia">Em dia {{ resumo.emDia }}</v-chip>
          <v-chip value="nao_encontrado">Não encontrados {{ resumo.naoEncontrados }}</v-chip>
        </v-chip-group>

        <v-list v-if="visiveis.length > 0" lines="two" border rounded>
          <ItemProdutoLoja
            v-for="item in visiveis"
            :key="item.produto.id"
            :item="item"
            :subtitulo="subtituloItem(item)"
            @click="abrirItem(item)"
          />
        </v-list>
        <EstadoVazio v-else v-bind="VAZIOS[filtro]" />
      </template>
      <EstadoVazio
        v-else
        :icone="mdiFormatListChecks"
        mensagem="A lista ainda está vazia"
        dica="Ela mostra o que mais vende na loja própria. Importe as vendas dela em Estoque."
      />
    </template>

    <v-dialog v-model="leitorAberto" :fullscreen="mobile" max-width="560">
      <v-card>
        <v-toolbar density="compact" color="transparent">
          <v-toolbar-title>Escanear produtos</v-toolbar-title>
          <v-btn :icon="mdiClose" aria-label="Fechar" @click="leitorAberto = false" />
        </v-toolbar>
        <!-- v-if: com a folha de preço aberta, a câmera fica desligada. -->
        <v-card-text v-if="leitorAberto">
          <template v-if="leitura === 'lendo'">
            <template v-if="digitando">
              <EanManual autofocus @buscar="lerCodigo" />
              <v-btn variant="tonal" size="large" block :prepend-icon="mdiBarcodeScan" @click="digitando = false">
                Usar a câmera
              </v-btn>
            </template>
            <LeitorCodigoBarras v-else :ignorar="ultimoCodigo" @detectado="lerCodigo" @usar-manual="digitando = true" />
          </template>
          <template v-else-if="leitura === 'consultando'">
            <v-progress-linear indeterminate class="mb-4" />
            <p class="text-medium-emphasis text-center" role="status">Consultando o código...</p>
          </template>
          <v-alert v-else :type="leitura === 'erro' ? 'error' : 'warning'" variant="tonal">
            <p v-if="leitura === 'erro'">{{ erroLeitura }}</p>
            <p v-else>O código {{ ultimoCodigo }} não está no cadastro.</p>
            <div class="d-flex flex-wrap ga-2 mt-3">
              <v-btn color="primary" size="large" @click="continuar">Continuar escaneando</v-btn>
              <v-btn v-if="leitura === 'nao_cadastrado'" variant="text" size="large" @click="cadastrar">Cadastrar</v-btn>
            </div>
          </v-alert>
        </v-card-text>
      </v-card>
    </v-dialog>

    <FolhaRegistroPreco
      v-model="registrando"
      :produto-nome="emColeta?.nome ?? ''"
      :ultimo="emColeta?.ultimo ?? null"
      :erros="errosPreco"
      :mensagem-erro="erroPreco || erroMarcacao || erroAjuste"
      :confirmacao="confirmacao"
      :carregando="salvando"
      @salvar="aoSalvar"
      @confirmar="aoConfirmar"
      @corrigir="corrigir"
    >
      <!-- Quem escaneou está com o produto na mão: estas opções são de quem veio pela lista. -->
      <template v-if="emColeta?.item && !escaneando" #acoes>
        <v-btn
          v-if="emColeta.item.situacao === 'pendente'"
          variant="text"
          size="large"
          block
          :loading="marcando"
          :disabled="salvando"
          @click="aoNaoAchar"
        >
          Não achei nesta loja
        </v-btn>
        <v-btn v-if="ehAdmin" variant="text" size="large" block :loading="ajustando" :disabled="salvando" @click="aoTirar">
          Tirar da lista
        </v-btn>
      </template>
    </FolhaRegistroPreco>

    <FolhaAcao v-model="cadastrando" titulo="Cadastrar produto">
      <v-alert v-if="erroProduto" type="error" variant="tonal" class="mb-3">{{ erroProduto }}</v-alert>
      <FormularioProduto
        v-if="cadastrando"
        :ean="eanNovo"
        :erros="errosProduto"
        :carregando="salvandoProduto"
        @salvar="salvarCadastro"
        @cancelar="cadastrando = false"
      />
    </FolhaAcao>

    <FolhaAcao v-model="ajustesAbertos" titulo="Ajustar lista">
      <AjustesLista
        v-if="ajustesAbertos"
        :ajustes="ajustes"
        :resultados="produtosAchados"
        :ocupado="ajustando"
        :erro="erroAjuste"
        @pesquisar="pesquisar"
        @incluir="aoIncluir"
        @remover="aoRemoverAjuste"
      />
    </FolhaAcao>

    <v-snackbar
      :key="numeroAviso"
      :model-value="!!aviso"
      :timeout="aviso?.desfazer ? 8000 : 2500"
      :color="aviso?.cor"
      @update:model-value="(aberto: boolean) => { if (!aberto) aviso = null }"
    >
      {{ aviso?.texto }}
      <template v-if="aviso?.desfazer" #actions>
        <v-btn variant="text" :loading="desfazendo || marcando" @click="aviso.desfazer">Desfazer</v-btn>
      </template>
    </v-snackbar>
  </div>
</template>

<style scoped>
.pagina-coleta {
  max-width: 720px;
  margin-inline: auto;
}
</style>
