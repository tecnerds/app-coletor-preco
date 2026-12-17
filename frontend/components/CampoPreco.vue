<script setup lang="ts">
import type { VTextField } from 'vuetify/components'
import { mascararCentavos } from '~/utils/preco'

/** Campo de dinheiro com centavos automáticos: digitar 1500 mostra 15,00. O valor é o texto mostrado. */
defineProps<{ label: string; errorMessages?: string }>()
const modelo = defineModel<string>({ required: true })

const campo = ref<VTextField | null>(null)

async function aoDigitar(texto: string | null) {
  const mascarado = mascararCentavos(texto ?? '')
  modelo.value = mascarado
  await nextTick()
  // Se a máscara não mudou (uma letra digitada), o Vue não redesenha o campo: o texto é acertado aqui.
  const input = campo.value?.$el.querySelector('input') as HTMLInputElement | null
  if (!input) return
  if (input.value !== mascarado) input.value = mascarado
  // Os dígitos entram sempre pela direita.
  input.setSelectionRange(mascarado.length, mascarado.length)
}

defineExpose({ focus: () => campo.value?.focus() })
</script>

<template>
  <v-text-field
    ref="campo"
    :model-value="modelo"
    :label="label"
    :error-messages="errorMessages"
    prefix="R$"
    inputmode="numeric"
    autocomplete="off"
    @update:model-value="aoDigitar"
  />
</template>
