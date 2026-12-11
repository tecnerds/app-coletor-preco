<script setup lang="ts">
const props = defineProps<{
  erros: Record<string, string>
  carregando: boolean
  diferenca: (texto: string) => string | null
}>()

const emit = defineEmits<{ salvar: [quantidade: string] }>()

const quantidade = ref('')
const campo = ref<{ focus: () => void } | null>(null)

onMounted(() => campo.value?.focus())
const previa = computed(() => (quantidade.value.trim() ? props.diferenca(quantidade.value) : null))
const erro = computed(() => props.erros.quantidade ?? props.erros.quantidadeContada)
</script>

<template>
  <v-form @submit.prevent="emit('salvar', quantidade)">
    <v-text-field
      ref="campo"
      v-model="quantidade"
      label="Quantidade contada"
      inputmode="decimal"
      autocomplete="off"
      autofocus
      :error-messages="erro"
    />
    <p v-if="previa" class="text-h6 mb-4">Diferença: {{ previa }}</p>
    <div class="barra-acao">
      <v-btn type="submit" color="primary" size="x-large" block :loading="carregando">Salvar contagem</v-btn>
    </div>
  </v-form>
</template>
