<script setup lang="ts">
import { mdiMagnify, mdiPlus, mdiStorefront, mdiStoreOffOutline } from '@mdi/js'
import type { LojaAtual } from '~/composables/useSessao'
import type { NovaLoja } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'
import { filtrarLojas } from '~/utils/lojas'
import { PAGINA_INICIAL } from '~/utils/navegacao'

const { mobile } = useDisplay()
const { lojas, carregando, erro, carregar, criar } = useLojas()
const { definir } = useLojaAtual()

const filtro = ref('')
const lojasFiltradas = computed(() => filtrarLojas(lojas.value, filtro.value))

const formularioAberto = ref(false)
const salvando = ref(false)
const errosFormulario = ref<Record<string, string>>({})
const erroFormulario = ref('')

onMounted(carregar)

async function escolher(loja: LojaAtual) {
  definir(loja)
  await navigateTo(PAGINA_INICIAL)
}

function abrirFormulario() {
  errosFormulario.value = {}
  erroFormulario.value = ''
  formularioAberto.value = true
}

async function salvar(dados: NovaLoja) {
  errosFormulario.value = {}
  erroFormulario.value = ''
  salvando.value = true
  try {
    const nova = await criar(dados)
    formularioAberto.value = false
    await escolher(nova)
  } catch (e) {
    const traduzido = traduzirErroApi(e)
    if (Object.keys(traduzido.campos).length > 0) errosFormulario.value = traduzido.campos
    else erroFormulario.value = traduzido.mensagem
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <div class="pagina-estreita">
    <div class="d-flex align-center ga-2 mb-4">
      <h1 class="text-h5 font-weight-bold flex-grow-1">Escolha a loja</h1>
      <v-btn color="primary" size="large" :prepend-icon="mdiPlus" @click="abrirFormulario">Nova loja</v-btn>
    </div>

    <v-text-field
      v-model="filtro"
      label="Filtrar por nome, rede ou cidade"
      :prepend-inner-icon="mdiMagnify"
      clearable
      hide-details
      class="mb-4"
    />

    <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="carregar" />
    <v-skeleton-loader v-if="carregando && lojas.length === 0" type="list-item-two-line@5" class="mb-4" aria-label="Carregando" />
    <v-progress-linear v-else-if="carregando" indeterminate class="mb-4" />

    <v-list v-if="lojasFiltradas.length > 0" lines="two" border rounded>
      <v-list-item
        v-for="loja in lojasFiltradas"
        :key="loja.id"
        :title="loja.nome"
        :subtitle="[loja.rede, loja.cidade].filter(Boolean).join(' · ')"
        :prepend-icon="mdiStorefront"
        min-height="56"
        @click="escolher(loja)"
      >
        <template v-if="loja.propria" #append>
          <v-chip size="small" color="primary" label>Própria</v-chip>
        </template>
      </v-list-item>
    </v-list>
    <EstadoVazio
      v-else-if="!carregando && !erro"
      :icone="mdiStoreOffOutline"
      mensagem="Nenhuma loja encontrada"
      dica="Cadastre uma nova loja para começar a coletar."
    />

    <v-bottom-sheet v-if="mobile" v-model="formularioAberto">
      <v-card>
        <v-card-title>Nova loja</v-card-title>
        <v-card-text>
          <v-alert v-if="erroFormulario" type="error" variant="tonal" class="mb-4">{{ erroFormulario }}</v-alert>
          <FormularioLoja :erros="errosFormulario" :carregando="salvando" @salvar="salvar" />
        </v-card-text>
      </v-card>
    </v-bottom-sheet>
    <v-dialog v-else v-model="formularioAberto" max-width="480">
      <v-card>
        <v-card-title>Nova loja</v-card-title>
        <v-card-text>
          <v-alert v-if="erroFormulario" type="error" variant="tonal" class="mb-4">{{ erroFormulario }}</v-alert>
          <FormularioLoja :erros="errosFormulario" :carregando="salvando" @salvar="salvar" />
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
