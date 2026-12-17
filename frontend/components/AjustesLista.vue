<script setup lang="ts">
import { mdiMagnify } from '@mdi/js'
import type { AjusteLista, Produto } from '~/types/api'
import { formatarIdade } from '~/utils/datas'

/** Os ajustes do administrador na lista de coleta: incluir um produto e desfazer o que já foi ajustado. */
const props = defineProps<{
  ajustes: AjusteLista[]
  /** Produtos achados pela busca. */
  resultados: Produto[]
  ocupado: boolean
  erro: string
}>()

const emit = defineEmits<{ pesquisar: [texto: string]; incluir: [produtoId: number]; remover: [produtoId: number] }>()

const busca = ref('')
const jaIncluido = (id: number) => props.ajustes.some((a) => a.produtoId === id && a.tipo === 'incluir')
const descricao = (a: AjusteLista) =>
  `${a.tipo === 'incluir' ? 'Incluído' : 'Tirado'} por ${a.ajustadoPor} · ${formatarIdade(a.ajustadoEm)}`
</script>

<template>
  <div data-testid="ajustes-lista">
    <p class="text-body-2 text-medium-emphasis mb-4">
      A lista são os 100 produtos que mais vendem. Os ajustes valem para todas as lojas.
    </p>
    <v-alert v-if="erro" type="error" variant="tonal" class="mb-3">{{ erro }}</v-alert>

    <v-text-field
      v-model="busca"
      label="Incluir um produto"
      :prepend-inner-icon="mdiMagnify"
      autocomplete="off"
      clearable
      hide-details
      class="mb-2"
      @update:model-value="emit('pesquisar', $event ?? '')"
    />
    <v-list v-if="busca?.trim() && resultados.length > 0" border rounded class="mb-4 ajustes__resultados">
      <v-list-item v-for="produto in resultados" :key="produto.id" :title="produto.nome" min-height="56">
        <template #append>
          <v-chip v-if="jaIncluido(produto.id)" size="small" color="success" label class="ms-2">Na lista</v-chip>
          <v-btn v-else variant="tonal" color="primary" class="ms-2" :disabled="ocupado" @click="emit('incluir', produto.id)">
            Incluir
          </v-btn>
        </template>
      </v-list-item>
    </v-list>

    <h3 class="text-subtitle-1 font-weight-medium mt-4">Ajustes feitos</h3>
    <p v-if="ajustes.length === 0" class="text-body-2 text-medium-emphasis">
      Nenhum. Para tirar um produto, toque nele na lista.
    </p>
    <v-list v-else class="py-0">
      <v-list-item v-for="ajuste in ajustes" :key="ajuste.produtoId" class="px-0">
        <div class="font-weight-medium">{{ ajuste.produtoNome }}</div>
        <div class="text-body-2 text-medium-emphasis">{{ descricao(ajuste) }}</div>
        <v-btn variant="text" color="primary" class="ms-n4" :disabled="ocupado" @click="emit('remover', ajuste.produtoId)">
          Voltar ao automático
        </v-btn>
      </v-list-item>
    </v-list>
  </div>
</template>

<style scoped>
.ajustes__resultados {
  max-height: 40vh;
  overflow-y: auto;
}
.ajustes__resultados :deep(.v-list-item-title) {
  white-space: normal;
}
</style>
