<script setup lang="ts">
import type { SubmitEventPromise } from 'vuetify'
import type { DadosProduto } from '~/composables/useCadastrarProduto'

const props = defineProps<{
  ean: string
  erros: Record<string, string>
  carregando: boolean
}>()

const emit = defineEmits<{
  salvar: [dados: DadosProduto]
  cancelar: []
}>()

const unidades = ['un', 'kg', 'g', 'L', 'ml', 'pct', 'cx']

const nome = ref('')
const marca = ref('')
const unidade = ref<string | null>(null)

const regraObrigatoria = (valor: string) => !!valor?.trim() || 'Campo obrigatório'
const opcional = (valor: string | null) => valor?.trim() || null

async function enviar(evento: SubmitEventPromise) {
  const { valid } = await evento
  if (!valid) return
  emit('salvar', { nome: nome.value.trim(), marca: opcional(marca.value), unidade: opcional(unidade.value) })
}
</script>

<template>
  <v-form @submit.prevent="enviar">
    <v-text-field :model-value="props.ean" label="Código de barras" readonly :error-messages="erros.ean" />
    <v-text-field v-model="nome" label="Nome" autocomplete="off" :rules="[regraObrigatoria]" :error-messages="erros.nome" />
    <v-text-field v-model="marca" label="Marca" autocomplete="off" :error-messages="erros.marca" />
    <v-combobox v-model="unidade" label="Unidade" :items="unidades" :error-messages="erros.unidade" />
    <div class="d-flex flex-column flex-sm-row-reverse ga-2">
      <v-btn type="submit" color="primary" size="large" :loading="carregando" class="flex-sm-grow-1">Salvar produto</v-btn>
      <v-btn variant="text" size="large" @click="emit('cancelar')">Cancelar</v-btn>
    </div>
  </v-form>
</template>
