<script setup lang="ts">
import type { DadosEntrada } from '~/composables/useEntradaEstoque'

defineProps<{
  erros: Record<string, string>
  carregando: boolean
}>()

const emit = defineEmits<{ salvar: [dados: DadosEntrada] }>()

const quantidade = ref('')
const custo = ref('')
const documento = ref('')
const podeSalvar = computed(() => quantidade.value.trim() !== '')
const campo = ref<{ focus: () => void } | null>(null)

onMounted(() => campo.value?.focus())
</script>

<template>
  <v-form @submit.prevent="emit('salvar', { quantidade, custo, documento })">
    <v-text-field
      ref="campo"
      v-model="quantidade"
      label="Quantidade"
      inputmode="decimal"
      enterkeyhint="next"
      autocomplete="off"
      :error-messages="erros.quantidade"
    />
    <v-text-field
      v-model="custo"
      label="Custo unitário (opcional)"
      prefix="R$"
      inputmode="decimal"
      autocomplete="off"
      :error-messages="erros.custoUnitario"
    />
    <v-text-field
      v-model="documento"
      label="Nota / observação (opcional)"
      autocomplete="off"
      :error-messages="erros.documento"
    />
    <div class="barra-acao">
      <v-btn type="submit" color="primary" size="x-large" block :loading="carregando" :disabled="!podeSalvar">
        Registrar entrada
      </v-btn>
    </div>
  </v-form>
</template>
