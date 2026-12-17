<script setup lang="ts">
import type { ConfirmacaoPreco, DadosPreco } from '~/composables/useRegistrarPreco'
import type { UltimoPreco } from '~/types/api'

/** A folha de registrar preço, usada nas telas Preço e Coleta. A lógica fica em useRegistrarPreco. */
defineProps<{
  produtoNome: string
  /** Último preço nesta loja, para o "Mesmo preço"; null quando ainda não há. */
  ultimo: UltimoPreco | null
  erros: Record<string, string>
  mensagemErro: string
  /** Preço fora do normal, à espera de confirmação. */
  confirmacao: ConfirmacaoPreco | null
  carregando: boolean
}>()

const emit = defineEmits<{ salvar: [dados: DadosPreco]; confirmar: []; corrigir: [] }>()

const aberta = defineModel<boolean>({ required: true })
const formulario = ref<{ focar: () => void } | null>(null)

/** O preço digitado continua no formulário para ser corrigido. */
async function corrigir() {
  emit('corrigir')
  await nextTick()
  formulario.value?.focar()
}
</script>

<template>
  <FolhaAcao v-model="aberta" titulo="Registrar preço">
    <p class="text-subtitle-1 font-weight-medium mb-3">{{ produtoNome }}</p>
    <v-alert v-if="mensagemErro" type="error" variant="tonal" class="mb-3">{{ mensagemErro }}</v-alert>
    <ConfirmacaoPreco
      v-if="confirmacao"
      :preco="confirmacao.preco"
      :referencia="confirmacao.referencia"
      :carregando="carregando"
      @corrigir="corrigir"
      @confirmar="$emit('confirmar')"
    />
    <!-- v-show: na confirmação o formulário só some, guardando o preço digitado. -->
    <FormularioPreco
      v-if="aberta"
      v-show="!confirmacao"
      ref="formulario"
      :ultimo="ultimo"
      :erros="erros"
      :carregando="carregando"
      @salvar="$emit('salvar', $event)"
    />
    <div v-if="$slots.acoes && !confirmacao" class="mt-2">
      <slot name="acoes" />
    </div>
  </FolhaAcao>
</template>
