<script setup lang="ts">
import { mdiRepeat } from '@mdi/js'
import type { DadosPreco } from '~/composables/useRegistrarPreco'
import type { UltimoPreco } from '~/types/api'
import { formatarIdade } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

const props = defineProps<{
  /** Último preço nesta loja: se a etiqueta não mudou, um toque grava o mesmo valor. */
  ultimo?: UltimoPreco | null
  erros: Record<string, string>
  carregando: boolean
}>()

const emit = defineEmits<{ salvar: [dados: DadosPreco] }>()

const preco = ref('')
const emPromocao = ref(false)
const podeSalvar = computed(() => preco.value !== '')
const campoPreco = ref<{ focus: () => void } | null>(null)

const focar = () => campoPreco.value?.focus()
onMounted(focar)
defineExpose({ focar })

const resumoUltimo = computed(() => {
  if (!props.ultimo) return ''
  const { preco: valor, coletadoEm, emPromocao: promocao } = props.ultimo
  return [formatarPreco(valor), formatarIdade(coletadoEm), promocao ? 'em promoção' : null].filter(Boolean).join(' · ')
})

function repetir({ preco: valor, emPromocao: promocao }: UltimoPreco) {
  emit('salvar', { preco: valor, emPromocao: promocao })
}

function enviar() {
  emit('salvar', { preco: preco.value, emPromocao: emPromocao.value })
}
</script>

<template>
  <v-form @submit.prevent="enviar">
    <template v-if="ultimo">
      <p class="text-body-2 text-medium-emphasis mb-2">Último preço: {{ resumoUltimo }}</p>
      <v-btn
        color="primary"
        variant="tonal"
        size="large"
        block
        class="mb-5"
        :prepend-icon="mdiRepeat"
        :disabled="carregando"
        @click="repetir(ultimo)"
      >
        Mesmo preço: {{ formatarPreco(ultimo.preco) }}
      </v-btn>
    </template>
    <CampoPreco
      ref="campoPreco"
      v-model="preco"
      label="Preço"
      enterkeyhint="done"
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
