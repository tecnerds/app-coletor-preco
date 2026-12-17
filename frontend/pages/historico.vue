<script setup lang="ts">
import { mdiArrowLeft, mdiHistory } from '@mdi/js'
import type { ColetaDetalhada } from '~/types/api'

const { loja } = useLojaAtual()
const { usuario, ehAdmin, carregarPerfil } = useAutenticacao()
const {
  itens,
  temMais,
  carregando,
  erro,
  daEquipe,
  ocupado,
  erroAcao,
  carregar,
  carregarMais,
  filtrarPorLoja,
  verEquipe,
  excluir,
  irParaLoja,
  limparErroAcao,
} = useHistorico()

const soLojaAtual = ref(false)
const detalheAberto = ref(false)
const escolhida = ref<ColetaDetalhada | null>(null)
const excluida = ref(false)

onMounted(() => {
  void carregar()
  // Sem o perfil (página recarregada), a lista funciona igual; só falta a opção do administrador.
  if (!usuario.value) carregarPerfil().catch(() => {})
})

function abrirDetalhe(coleta: ColetaDetalhada) {
  limparErroAcao()
  escolhida.value = coleta
  detalheAberto.value = true
}

async function aoVerProduto() {
  const coleta = escolhida.value
  if (coleta && (await irParaLoja(coleta.lojaId))) await navigateTo(`/consultar?produto=${coleta.produtoId}`)
}

async function aoExcluir() {
  if (!escolhida.value || !(await excluir(escolhida.value.id))) return
  detalheAberto.value = false
  excluida.value = true
}

function alternarFiltro(ativo: boolean | null) {
  void filtrarPorLoja(ativo && loja.value ? loja.value.id : null)
}
</script>

<template>
  <div>
    <v-btn variant="text" :prepend-icon="mdiArrowLeft" to="/perfil" class="mb-2">Voltar</v-btn>
    <h1 class="text-h5 font-weight-bold mb-2">Minhas coletas</h1>

    <v-switch
      v-if="loja"
      v-model="soLojaAtual"
      label="Só a loja atual"
      color="primary"
      density="comfortable"
      hide-details
      class="mb-2"
      @update:model-value="alternarFiltro"
    />
    <v-switch
      v-if="ehAdmin"
      :model-value="daEquipe"
      label="De toda a equipe"
      color="primary"
      density="comfortable"
      hide-details
      class="mb-2"
      @update:model-value="verEquipe($event === true)"
    />

    <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="carregar" />
    <v-skeleton-loader v-if="carregando && itens.length === 0" type="list-item-two-line@5" class="mb-4" aria-label="Carregando" />
    <v-progress-linear v-else-if="carregando" indeterminate class="mb-4" />

    <v-list v-if="itens.length > 0" lines="two" border rounded>
      <ItemColeta
        v-for="coleta in itens"
        :key="coleta.id"
        :coleta="coleta"
        :mostrar-quem="daEquipe"
        @click="abrirDetalhe(coleta)"
      />
    </v-list>
    <EstadoVazio
      v-else-if="!carregando && !erro"
      :icone="mdiHistory"
      mensagem="Nenhuma coleta registrada"
      dica="Os preços que você coletar aparecem aqui."
    />

    <v-btn v-if="temMais" block size="large" variant="tonal" class="mt-4" :loading="carregando" @click="carregarMais">
      Carregar mais
    </v-btn>

    <FolhaAcao v-model="detalheAberto" titulo="Coleta">
      <v-alert v-if="erroAcao" type="error" variant="tonal" class="mb-3">{{ erroAcao }}</v-alert>
      <DetalheColeta
        v-if="detalheAberto && escolhida"
        :coleta="escolhida"
        :loja-atual-id="loja?.id ?? null"
        :ocupado="ocupado"
        @ver="aoVerProduto"
        @excluir="aoExcluir"
      />
    </FolhaAcao>
    <v-snackbar v-model="excluida" color="info" :timeout="2500">Preço excluído</v-snackbar>
  </div>
</template>
