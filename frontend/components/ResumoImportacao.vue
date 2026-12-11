<script setup lang="ts">
import type { PreviaImportacao } from '~/types/estoque'

const props = defineProps<{
  previa: PreviaImportacao
  /** Conflitos devolvidos pela confirmação (422), além dos da prévia. */
  conflitosExtras?: PreviaImportacao['conflitos']
}>()

/** '2026-09-19' → '19/09/2026' (sem passar por Date, para não sofrer com fuso). */
function formatarDia(dia: string) {
  const [ano, mes, d] = dia.split('-')
  return `${d}/${mes}/${ano}`
}

const conflitos = computed(() => [...props.previa.conflitos, ...(props.conflitosExtras ?? [])])
const totais = computed(() => [
  { rotulo: 'Produtos no arquivo', valor: props.previa.totais.produtos },
  { rotulo: 'Produtos novos', valor: props.previa.totais.produtosNovos },
  { rotulo: 'Produtos existentes', valor: props.previa.totais.produtosExistentes },
  { rotulo: 'Sem EAN', valor: props.previa.totais.semEan },
  { rotulo: 'Vendas', valor: props.previa.totais.vendas },
])
</script>

<template>
  <div>
    <v-alert v-if="previa.jaImportado" type="warning" variant="tonal" class="mb-4">
      Este arquivo já foi importado nesta loja.
    </v-alert>

    <v-alert v-for="conflito in conflitos" :key="`${conflito.codigoProduto}-${conflito.mensagem}`" type="error" variant="tonal" class="mb-2">
      Produto {{ conflito.codigoProduto }}: {{ conflito.mensagem }}
    </v-alert>

    <p v-if="previa.periodo" class="mb-2">
      Período: {{ formatarDia(previa.periodo.inicio) }} a {{ formatarDia(previa.periodo.fim) }}
    </p>

    <v-row dense class="mb-4">
      <v-col v-for="total in totais" :key="total.rotulo" cols="6" sm="4">
        <v-card variant="tonal">
          <v-card-text class="text-center">
            <div class="text-h5">{{ total.valor }}</div>
            <div class="text-caption">{{ total.rotulo }}</div>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <v-expansion-panels v-if="previa.avisos.length > 0" class="mb-4">
      <v-expansion-panel eager :title="`Avisos (${previa.avisos.length})`">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item
              v-for="(aviso, i) in previa.avisos"
              :key="i"
              :title="aviso.mensagem"
              :subtitle="`Linha ${aviso.linha} · produto ${aviso.codigoProduto}`"
            />
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>
