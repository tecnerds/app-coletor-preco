<script setup lang="ts">
import { mdiBarcode, mdiMagnify, mdiTagOffOutline } from '@mdi/js'

const { mobile } = useDisplay()
const { resultados, carregando, erro, erroCodigo, eanNaoCadastrado, buscar, buscarPorCodigo } = useProdutos()

const texto = ref('')
const dialogoAberto = ref(false)

onMounted(() => buscar(''))

watch(texto, (novo) => buscar(novo ?? ''))

function abrirDialogo() {
  erroCodigo.value = ''
  eanNaoCadastrado.value = ''
  dialogoAberto.value = true
}

async function aoBuscarCodigo(ean: string) {
  const produto = await buscarPorCodigo(ean)
  if (!produto) return
  dialogoAberto.value = false
  await navigateTo(`/produtos/${produto.id}`)
}
</script>

<template>
  <div>
    <div class="d-flex align-center ga-2 mb-4">
      <h1 class="text-h5 font-weight-bold flex-grow-1">Produtos</h1>
      <v-btn variant="tonal" size="large" :prepend-icon="mdiBarcode" @click="abrirDialogo">Buscar por código</v-btn>
    </div>

    <v-text-field
      v-model="texto"
      label="Buscar por nome ou marca"
      enterkeyhint="search"
      :prepend-inner-icon="mdiMagnify"
      clearable
      hide-details
      class="mb-4"
    />

    <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="buscar(texto)" />
    <v-skeleton-loader v-if="carregando && resultados.length === 0" type="list-item-two-line@5" class="carregando-lista mb-4" aria-label="Carregando" />
    <v-progress-linear v-else-if="carregando" indeterminate class="carregando-lista mb-4" />

    <v-list v-if="resultados.length > 0" lines="two" border rounded>
      <v-list-item
        v-for="produto in resultados"
        :key="produto.id"
        :title="produto.nome"
        :subtitle="[produto.marca, produto.ean ? `EAN ${produto.ean}` : 'Sem EAN'].filter(Boolean).join(' · ')"
        min-height="56"
        @click="navigateTo(`/produtos/${produto.id}`)"
      />
    </v-list>
    <EstadoVazio
      v-else-if="!carregando && !erro"
      :icone="mdiTagOffOutline"
      mensagem="Nenhum produto encontrado"
      dica="Tente outro nome ou busque pelo código de barras."
    />

    <v-dialog v-model="dialogoAberto" :fullscreen="mobile" max-width="480">
      <v-card>
        <v-card-title>Buscar por código</v-card-title>
        <v-card-text>
          <EanManual autofocus :erro="erroCodigo" @buscar="aoBuscarCodigo" />
          <v-alert v-if="eanNaoCadastrado" type="warning" variant="tonal" class="mt-2">
            <p>Produto não cadastrado</p>
            <v-btn
              color="primary"
              class="mt-2"
              :to="`/coletar?ean=${eanNaoCadastrado}`"
              @click="dialogoAberto = false"
            >
              Cadastrar na coleta
            </v-btn>
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn size="large" @click="dialogoAberto = false">Fechar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
