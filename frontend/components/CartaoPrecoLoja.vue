<script setup lang="ts">
import {
  mdiAlertCircleOutline,
  mdiArrowUpThin,
  mdiBarcode,
  mdiCheckCircleOutline,
  mdiClockOutline,
  mdiPound,
  mdiShapeOutline,
  mdiTagOutline,
  mdiTrophyOutline,
} from '@mdi/js'
import type { Produto, UltimoPreco } from '~/types/api'
import type { ResumoComparacao } from '~/utils/comparacao-precos'
import { formatarDataRelativa, formatarIdade, idadeDoPreco } from '~/utils/datas'
import { formatarPreco, partesDoPreco } from '~/utils/preco'

/** Painel do produto: marca, nome, o preço desta loja como etiqueta de gôndola e, no rodapé, os dados do cadastro. */
const props = defineProps<{
  produto: Produto
  /** Último preço nesta loja; null quando ainda não foi registrado. */
  preco: UltimoPreco | null
  /** Código interno da loja (o da etiqueta). */
  codigo?: string | null
  categoria?: string | null
  subcategoria?: string | null
  /** Esta loja comparada com as outras; null quando não há o que comparar. */
  resumo?: ResumoComparacao | null
}>()

// Status com cor, ícone e texto, nunca só cor.
const SELOS = {
  recente: { cor: 'success', icone: mdiCheckCircleOutline },
  atencao: { cor: 'warning', icone: mdiClockOutline },
  antigo: { cor: 'error', icone: mdiAlertCircleOutline },
} as const

const etiquetas = computed(() => {
  const categoria = [props.categoria, props.subcategoria].filter(Boolean).join(' · ')
  return [
    props.produto.ean ? { texto: `EAN ${props.produto.ean}`, icone: mdiBarcode } : null,
    props.codigo ? { texto: `Cód. ${props.codigo}`, icone: mdiPound } : null,
    props.produto.unidade ? { texto: props.produto.unidade, icone: undefined } : null,
    categoria ? { texto: categoria, icone: mdiShapeOutline } : null,
  ].filter((etiqueta) => etiqueta !== null)
})

const partes = computed(() => (props.preco ? partesDoPreco(props.preco.preco) : null))
const idade = computed(() => (props.preco ? idadeDoPreco(props.preco.coletadoEm) : null))
const selo = computed(() => (idade.value ? SELOS[idade.value] : null))
const textoIdade = computed(() => {
  if (!props.preco) return ''
  const quando = formatarDataRelativa(props.preco.coletadoEm)
  // Passadas 48 h, a data ajuda a conferir com a etiqueta da gôndola.
  const data = /^\d/.test(quando) ? ` · ${quando}` : ''
  return `Atualizado ${formatarIdade(props.preco.coletadoEm)}${data}`
})
</script>

<template>
  <v-card class="painel-produto" border flat>
    <v-card-text class="pa-5 pa-md-6">
      <div v-if="produto.marca" data-testid="marca" class="text-overline text-primary marca">{{ produto.marca }}</div>
      <h2 class="nome-produto">{{ produto.nome }}</h2>

      <!-- O preço logo abaixo do nome: no celular, cabe na primeira tela junto com a foto. -->
      <template v-if="preco && partes && selo">
        <div class="text-body-2 text-medium-emphasis mt-4">Preço nesta loja</div>
        <p data-testid="preco-loja" class="preco">
          <span class="d-sr-only">{{ formatarPreco(preco.preco) }}</span>
          <span class="preco__moeda" aria-hidden="true">{{ partes.moeda }}</span>
          <span class="preco__inteiros" aria-hidden="true">{{ partes.inteiros }}</span>
          <span class="preco__centavos" aria-hidden="true">,{{ partes.centavos }}</span>
        </p>
        <div class="d-flex flex-wrap align-center ga-2">
          <v-chip v-if="preco.emPromocao" color="primary" variant="flat" size="small" label :prepend-icon="mdiTagOutline">
            Promoção
          </v-chip>
          <v-chip :color="selo.cor" :prepend-icon="selo.icone" variant="tonal" size="small" label>{{ textoIdade }}</v-chip>
        </div>
        <p v-if="idade === 'antigo'" class="text-body-2 text-medium-emphasis mt-3">
          Preço com mais de 30 dias. Confira na gôndola e registre o de hoje.
        </p>
      </template>
      <div v-else class="mt-4">
        <div class="text-h6">Sem preço registrado nesta loja</div>
        <div class="text-body-2 text-medium-emphasis">Registre o primeiro preço deste produto.</div>
      </div>

      <div v-if="resumo" class="mt-4">
        <v-chip v-if="resumo.situacao === 'menor'" color="success" variant="tonal" label :prepend-icon="mdiTrophyOutline">
          Menor preço entre {{ resumo.lojas }} lojas{{ resumo.empate ? ', empatado' : '' }}
        </v-chip>
        <p v-else-if="resumo.situacao === 'acima'" class="resumo text-body-2">
          <v-icon :icon="mdiArrowUpThin" size="18" class="text-medium-emphasis" />
          {{ formatarPreco(resumo.diferenca) }} acima do menor preço ({{ resumo.lojaMenor }})
        </p>
        <p v-else class="resumo text-body-2">
          Menor preço registrado: {{ formatarPreco(resumo.menorPreco) }} ({{ resumo.lojaMenor }})
        </p>
      </div>

      <div v-if="$slots.acoes" class="mt-5">
        <slot name="acoes" />
      </div>

      <!-- Ficha do cadastro no rodapé, como as especificações de uma página de produto. -->
      <template v-if="etiquetas.length > 0">
        <v-divider class="mt-5 mb-4" />
        <div data-testid="etiquetas" class="d-flex flex-wrap ga-2">
          <v-chip
            v-for="etiqueta in etiquetas"
            :key="etiqueta.texto"
            :prepend-icon="etiqueta.icone"
            size="small"
            variant="outlined"
            label
            class="etiqueta"
          >
            {{ etiqueta.texto }}
          </v-chip>
        </div>
      </template>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.marca {
  line-height: 1.6;
  letter-spacing: 0.12em !important;
}

.nome-produto {
  font-size: 1.375rem;
  font-weight: 600;
  line-height: 1.3;
  text-wrap: balance;
  overflow-wrap: anywhere;
}

.etiqueta {
  font-variant-numeric: tabular-nums;
}

/* Etiqueta de gôndola: R$ pequeno, reais grandes e centavos no alto, na mesma fonte do resto do app. */
.preco {
  display: flex;
  align-items: flex-start;
  margin: 2px 0 12px;
  font-weight: 700;
  line-height: 1;
  color: rgb(var(--v-theme-on-surface));
}
.preco__moeda {
  margin: 0.55rem 0.35rem 0 0;
  font-size: 1.25rem;
  font-weight: 600;
}
.preco__inteiros {
  font-size: clamp(3.25rem, 11vw, 4.25rem);
  letter-spacing: -0.02em;
}
.preco__centavos {
  margin-top: 0.3rem;
  font-size: clamp(1.5rem, 5vw, 1.875rem);
}

.resumo {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0;
}
</style>
