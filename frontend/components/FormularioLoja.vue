<script setup lang="ts">
import type { SubmitEventPromise } from 'vuetify'
import type { NovaLoja } from '~/types/api'

defineProps<{
  erros: Record<string, string>
  carregando: boolean
}>()

const emit = defineEmits<{ salvar: [dados: NovaLoja] }>()

const nome = ref('')
const rede = ref('')
const cidade = ref('')
const endereco = ref('')
const propria = ref(false)

const regraObrigatoria = (valor: string) => !!valor?.trim() || 'Campo obrigatório'
const opcional = (valor: string) => valor.trim() || null

async function enviar(evento: SubmitEventPromise) {
  const { valid } = await evento
  if (!valid) return
  emit('salvar', {
    nome: nome.value.trim(),
    rede: opcional(rede.value),
    cidade: opcional(cidade.value),
    endereco: opcional(endereco.value),
    propria: propria.value,
  })
}
</script>

<template>
  <v-form @submit.prevent="enviar">
    <v-text-field v-model="nome" label="Nome" autocomplete="off" :rules="[regraObrigatoria]" :error-messages="erros.nome" />
    <v-text-field v-model="rede" label="Rede" autocomplete="off" :error-messages="erros.rede" />
    <v-text-field v-model="cidade" label="Cidade" autocomplete="off" :error-messages="erros.cidade" />
    <v-text-field v-model="endereco" label="Endereço" autocomplete="off" :error-messages="erros.endereco" />
    <v-checkbox v-model="propria" label="Loja própria" color="primary" density="comfortable" hide-details class="mb-2" />
    <v-btn type="submit" color="primary" size="large" block :loading="carregando">Salvar loja</v-btn>
  </v-form>
</template>
