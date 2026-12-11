<script setup lang="ts">
import { mdiBarcodeScan, mdiClose, mdiKeyboard, mdiWebcam } from '@mdi/js'
import type { Produto } from '~/types/api'

const props = defineProps<{
  resultados: Produto[]
  erroEan?: string
}>()

const emit = defineEmits<{
  'buscar-ean': [codigo: string]
  'buscar-nome': [termo: string]
  selecionar: [produto: Produto]
}>()

const { mobile } = useDisplay()
const leitorAberto = ref(false)
const digitandoNoCelular = ref(false)
const termo = ref('')
const campoEan = ref<{ focar: () => void } | null>(null)

const manualVisivel = computed(() => !mobile.value || digitandoNoCelular.value || !!props.erroEan)

function aoDetectar(codigo: string) {
  leitorAberto.value = false
  emit('buscar-ean', codigo)
}

function aoUsarManual() {
  leitorAberto.value = false
  digitandoNoCelular.value = true
}

function buscarNome() {
  emit('buscar-nome', termo.value)
}

function focar() {
  campoEan.value?.focar()
}

defineExpose({ focar })
</script>

<template>
  <div>
    <v-btn
      v-if="mobile"
      color="primary"
      size="x-large"
      block
      :prepend-icon="mdiBarcodeScan"
      class="mb-4"
      @click="leitorAberto = true"
    >
      Escanear código
    </v-btn>
    <v-btn
      v-if="mobile && !digitandoNoCelular"
      variant="text"
      size="large"
      block
      :prepend-icon="mdiKeyboard"
      @click="digitandoNoCelular = true"
    >
      Digitar o código
    </v-btn>

    <EanManual v-if="manualVisivel" ref="campoEan" autofocus :erro="erroEan" @buscar="emit('buscar-ean', $event)" />
    <v-btn v-if="!mobile" variant="tonal" size="large" :prepend-icon="mdiWebcam" @click="leitorAberto = true">
      Usar webcam
    </v-btn>

    <v-divider class="my-4" />

    <div class="d-flex align-start ga-2">
      <v-text-field
        v-model="termo"
        type="search"
        label="Buscar por nome"
        autocomplete="off"
        hide-details="auto"
        @keydown.enter.prevent="buscarNome"
      />
      <v-btn variant="tonal" size="large" height="56" @click="buscarNome">Buscar</v-btn>
    </div>
    <v-list v-if="resultados.length > 0" class="mt-2">
      <v-list-item
        v-for="produto in resultados"
        :key="produto.id"
        min-height="56"
        :title="produto.nome"
        :subtitle="produto.ean ? `EAN ${produto.ean}` : 'Sem EAN'"
        @click="emit('selecionar', produto)"
      />
    </v-list>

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
  </div>
</template>
