<script setup lang="ts">
import type { DadosPreco } from '~/composables/useRegistrarPreco'

defineProps<{
  erros: Record<string, string>
  carregando: boolean
}>()

const emit = defineEmits<{ salvar: [dados: DadosPreco] }>()

const preco = ref('')
const emPromocao = ref(false)
const podeSalvar = computed(() => preco.value.trim() !== '')
const campoPreco = ref<{ focus: () => void } | null>(null)

onMounted(() => campoPreco.value?.focus())

function enviar() {
  emit('salvar', { preco: preco.value, emPromocao: emPromocao.value })
}
</script>

<template>
  <v-form @submit.prevent="enviar">
    <v-text-field
      ref="campoPreco"
      v-model="preco"
      label="Preço"
      prefix="R$"
      inputmode="decimal"
      enterkeyhint="done"
      autocomplete="off"
      autofocus
      variant="outlined"
      class="campo-preco"
      :error-messages="erros.preco"
    />
    <v-switch v-model="emPromocao" label="Em promoção" color="primary" hide-details class="mb-2" />
    <div class="barra-acao">
      <v-btn type="submit" color="primary" size="x-large" block :loading="carregando" :disabled="!podeSalvar">
        Salvar preço
      </v-btn>
    </div>
  </v-form>
</template>

<style scoped>
.campo-preco :deep(input) {
  font-size: 1.75rem !important;
  font-weight: 600;
}
</style>
