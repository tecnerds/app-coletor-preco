<script setup lang="ts">
const props = defineProps<{
  autofocus?: boolean
  erro?: string
}>()

const emit = defineEmits<{ buscar: [valor: string] }>()

const valor = ref('')
const campo = ref<{ focus: () => void } | null>(null)

function enviar() {
  const texto = valor.value.trim()
  if (!texto) return
  emit('buscar', texto)
  valor.value = ''
}

function focar() {
  campo.value?.focus()
}

onMounted(() => {
  if (props.autofocus) focar()
})

defineExpose({ focar })
</script>

<template>
  <div class="d-flex align-start ga-2">
    <v-text-field
      ref="campo"
      v-model="valor"
      label="Código de barras"
      inputmode="numeric"
      autocomplete="off"
      :autofocus="autofocus"
      :error-messages="erro"
      @keydown.enter.prevent="enviar"
    />
    <v-btn color="primary" size="large" height="56" @click="enviar">Buscar</v-btn>
  </div>
</template>
