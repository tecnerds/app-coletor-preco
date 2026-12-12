<script setup lang="ts">
import { mdiAlertOutline, mdiCheckCircleOutline, mdiCheck, mdiContentCopy, mdiInformationOutline } from '@mdi/js'
import type { ConferenciaNfce, NotaFaltando } from '~/types/nfce'

const props = defineProps<{
  conferencia: ConferenciaNfce
  /** As chaves que faltam acabaram de ser copiadas. */
  copiado?: boolean
  /** A cópia automática falhou (clipboard só existe em HTTPS ou localhost): mostra as chaves para copiar à mão. */
  copiaFalhou?: boolean
}>()
const emit = defineEmits<{ 'copiar-chaves': [] }>()

const textoChavesInvalidas = computed(() => {
  const n = props.conferencia.chavesInvalidas.length
  return n > 0 ? ` · ${n} com chave inválida` : ''
})
const chavesFaltando = computed(() => props.conferencia.faltando.map((nota) => nota.chave).join('\n'))

const cabecalhos = [
  { title: 'Série', key: 'serie', sortable: false },
  { title: 'Número', key: 'numero', sortable: false },
  { title: 'Dia', key: 'dia', sortable: false },
  { title: 'Valor', key: 'valorTotal', sortable: false },
  { title: 'XML', key: 'extraido', sortable: false },
] as const

const linhasFaltando = computed(() =>
  props.conferencia.faltando.map((nota: NotaFaltando) => ({
    chave: nota.chave,
    serie: nota.serie ?? '—',
    numero: nota.numero ?? '—',
    dia: nota.dia ? formatarDiaIso(nota.dia) : '—',
    valorTotal: nota.valorTotal ? formatarPreco(nota.valorTotal) : '—',
    extraido: nota.extraido ? 'Já extraída' : 'Não extraída',
  })),
)
const algumaExtraida = computed(() => props.conferencia.faltando.some((nota) => nota.extraido))

const textoForaDaLista = computed(() => {
  const n = props.conferencia.foraDaLista
  return `${n} ${n === 1 ? 'nota importada' : 'notas importadas'} nesta loja, dentro do período da planilha, ${n === 1 ? 'não está' : 'não estão'} na planilha.`
})
const numeroOuTraco = (valor: number | string | null) => valor ?? '—'
</script>

<template>
  <div>
    <p class="text-subtitle-1 font-weight-medium mb-1">
      {{ formatarInteiro(conferencia.naLista) }} na lista × {{ formatarInteiro(conferencia.importadas) }} importadas · faltam
      {{ formatarInteiro(conferencia.faltando.length) }}{{ textoChavesInvalidas }}
    </p>
    <p v-if="conferencia.periodo" class="text-body-2 text-medium-emphasis mb-2">
      Período: {{ formatarDiaIso(conferencia.periodo.inicio) }} a {{ formatarDiaIso(conferencia.periodo.fim) }}
    </p>

    <div
      data-testid="soma"
      :data-confere="conferencia.somaConfere"
      class="d-flex align-start ga-2 mb-1"
      :class="conferencia.somaConfere ? 'text-success' : 'text-warning'"
    >
      <v-icon :icon="conferencia.somaConfere ? mdiCheckCircleOutline : mdiAlertOutline" class="mt-1" />
      <span v-if="conferencia.somaConfere">Soma confere: {{ formatarPreco(conferencia.valorImportado) }}</span>
      <span v-else>
        Soma não confere: {{ formatarPreco(conferencia.valorImportadoNaLista) }} na planilha ×
        {{ formatarPreco(conferencia.valorImportado) }} nos XML
      </span>
    </div>
    <p class="text-body-2 text-medium-emphasis mb-4">Total da planilha: {{ formatarPreco(conferencia.valorNaLista) }}</p>

    <v-alert v-if="conferencia.foraDaLista > 0" type="info" variant="tonal" density="compact" :icon="mdiInformationOutline" class="mb-4">
      {{ textoForaDaLista }}
    </v-alert>

    <template v-if="conferencia.faltando.length > 0">
      <h3 class="text-subtitle-1 font-weight-medium mb-1">Notas que faltam importar ({{ conferencia.faltando.length }})</h3>
      <p v-if="algumaExtraida" class="text-body-2 text-medium-emphasis mb-2">
        Já extraída: o Gerenciador já gravou o XML na pasta de extração; importe aquela pasta de novo.
      </p>
      <v-btn
        variant="tonal"
        size="large"
        block
        class="mb-2"
        :prepend-icon="copiado ? mdiCheck : mdiContentCopy"
        @click="emit('copiar-chaves')"
      >
        {{ copiado ? 'Chaves copiadas' : `Copiar chaves (${conferencia.faltando.length})` }}
      </v-btn>
      <v-textarea
        v-if="copiaFalhou"
        :model-value="chavesFaltando"
        label="Chaves que faltam (uma por linha)"
        readonly
        auto-grow
        rows="3"
        max-rows="8"
        class="mb-2"
      />
      <v-data-table
        :headers="cabecalhos"
        :items="linhasFaltando"
        item-value="chave"
        density="compact"
        :items-per-page="10"
        items-per-page-text="Itens por página"
        page-text="{0}-{1} de {2}"
        :items-per-page-options="[10, 25, 50]"
        mobile-breakpoint="sm"
        class="mb-4"
      />
    </template>
    <p v-else class="mb-4">Nenhuma nota faltando: tudo da planilha já foi importado.</p>

    <v-expansion-panels v-if="conferencia.chavesInvalidas.length > 0 || conferencia.valoresDiferentes.length > 0" multiple class="mb-4">
      <v-expansion-panel v-if="conferencia.chavesInvalidas.length > 0" eager :title="`Chaves inválidas (${conferencia.chavesInvalidas.length})`">
        <v-expansion-panel-text>
          <p class="text-body-2 mb-2">Provavelmente são notas não autorizadas ou inutilizadas. Confira no Alterdata.</p>
          <v-list density="compact">
            <v-list-item
              v-for="c in conferencia.chavesInvalidas"
              :key="c.linha"
              :title="`linha ${c.linha} · série ${numeroOuTraco(c.serie)} · número ${numeroOuTraco(c.numero)}`"
            >
              <!-- Fora da legenda (presa a uma linha): a chave de 40+ dígitos quebra em vez de virar "Chave:…". -->
              <div class="text-body-2 text-medium-emphasis text-break">Chave: {{ numeroOuTraco(c.chave) }}</div>
            </v-list-item>
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>

      <v-expansion-panel v-if="conferencia.valoresDiferentes.length > 0" eager :title="`Valores diferentes (${conferencia.valoresDiferentes.length})`">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item
              v-for="v in conferencia.valoresDiferentes"
              :key="v.chave"
              :title="`linha ${v.linha} · série ${numeroOuTraco(v.serie)} · número ${numeroOuTraco(v.numero)}`"
            >
              <div class="text-body-2 text-medium-emphasis text-break">
                {{ v.naLista === null ? 'sem valor na planilha' : `${formatarPreco(v.naLista)} na lista` }} × {{ formatarPreco(v.importado) }} no XML
              </div>
            </v-list-item>
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>
