<script setup lang="ts">
import { mdiTagOutline, mdiTrophyOutline } from '@mdi/js'
import type { ComparacaoPrecos, PrecoComparado } from '~/utils/comparacao-precos'
import { formatarIdade } from '~/utils/datas'
import { formatarPreco } from '~/utils/preco'

/**
 * Preço do produto nas lojas: a faixa, do menor ao maior preço, com esta loja em destaque, e a lista
 * em ordem de preço, que traz os mesmos valores para quem não usa a faixa (leitor de tela, toque).
 */
const props = defineProps<{ comparacao: ComparacaoPrecos }>()

const quantidade = computed(() => props.comparacao.itens.length)
const todasIguais = computed(() => props.comparacao.menor === props.comparacao.maior)
const subtitulo = computed(() =>
  todasIguais.value
    ? `Mesmo preço em ${quantidade.value} lojas`
    : `De ${formatarPreco(props.comparacao.menor)} a ${formatarPreco(props.comparacao.maior)} em ${quantidade.value} lojas`,
)
const atual = computed(() => props.comparacao.itens.find((item) => item.atual) ?? null)

const porcentagem = (posicao: number) => Math.round(posicao * 10_000) / 100

/** O rótulo "Esta loja" fica sobre o marcador, sem sair da faixa nas pontas. */
const estiloRotulo = computed(() => {
  const posicao = atual.value?.posicao ?? 0.5
  let deslocamento = 'translateX(-50%)'
  if (posicao < 0.15) deslocamento = 'translateX(-14px)'
  else if (posicao > 0.85) deslocamento = 'translateX(calc(-100% + 14px))'
  return { left: `${porcentagem(posicao)}%`, transform: deslocamento }
})

function descrever(item: PrecoComparado): string {
  const loja = item.atual ? `${item.preco.lojaNome} (esta loja)` : item.preco.lojaNome
  const promocao = item.preco.emPromocao ? ' em promoção' : ''
  return `${loja}: ${formatarPreco(item.preco.preco)}${promocao}, ${formatarIdade(item.preco.coletadoEm)}`
}

function textoDiferenca(diferenca: string): string {
  const valor = Number(diferenca)
  if (valor === 0) return 'mesmo preço'
  return `${formatarPreco(Math.abs(valor).toFixed(2))} ${valor < 0 ? 'mais barato' : 'mais caro'}`
}

// Esta loja se identifica no próprio subtítulo, sem etiqueta que quebre a linha em nomes compridos.
const subtituloLinha = (item: PrecoComparado) =>
  [item.atual ? 'Esta loja' : item.preco.lojaRede, formatarIdade(item.preco.coletadoEm)].filter(Boolean).join(' · ')
</script>

<template>
  <v-card border flat class="comparativo">
    <v-card-text class="pa-5 pa-md-6">
      <h2 class="text-subtitle-1 font-weight-bold">Comparação entre lojas</h2>
      <p class="text-body-2 text-medium-emphasis">{{ subtitulo }}</p>

      <div class="faixa" role="group" aria-label="Faixa de preço entre as lojas">
        <div class="faixa__rotulos">
          <span v-if="atual" data-testid="rotulo-atual" class="faixa__rotulo text-caption" :style="estiloRotulo">
            Esta loja
          </span>
        </div>
        <div class="faixa__pista">
          <div class="faixa__trilho" aria-hidden="true" />
          <v-tooltip v-for="item in comparacao.itens" :key="item.preco.lojaId" :text="descrever(item)" location="top">
            <template #activator="{ props: ativador }">
              <button
                v-bind="ativador"
                type="button"
                data-testid="marcador-loja"
                class="marcador"
                :class="{ 'marcador--atual': item.atual }"
                :style="{ left: `${porcentagem(item.posicao)}%` }"
                :aria-label="descrever(item)"
              />
            </template>
          </v-tooltip>
        </div>
        <div v-if="!todasIguais" class="faixa__extremos text-caption text-medium-emphasis" aria-hidden="true">
          <span>{{ formatarPreco(comparacao.menor) }}</span>
          <span>{{ formatarPreco(comparacao.maior) }}</span>
        </div>
      </div>

      <ul class="lojas">
        <li
          v-for="item in comparacao.itens"
          :key="item.preco.lojaId"
          data-testid="linha-loja"
          class="loja"
          :class="{ 'loja--atual': item.atual }"
        >
          <span class="loja__chave" :class="{ 'loja__chave--atual': item.atual }" aria-hidden="true" />
          <div class="loja__nome">
            <div class="loja__titulo">{{ item.preco.lojaNome }}</div>
            <div data-testid="detalhe-loja" class="text-caption text-medium-emphasis">{{ subtituloLinha(item) }}</div>
          </div>
          <div class="loja__valores">
            <div class="loja__preco">{{ formatarPreco(item.preco.preco) }}</div>
            <div v-if="item.diferenca !== null" class="text-caption text-medium-emphasis">
              {{ textoDiferenca(item.diferenca) }}
            </div>
            <div v-if="(item.menor && !todasIguais) || item.preco.emPromocao" class="d-flex flex-wrap justify-end ga-1 mt-1">
              <v-chip
                v-if="item.menor && !todasIguais"
                color="success"
                variant="tonal"
                size="x-small"
                label
                :prepend-icon="mdiTrophyOutline"
              >
                Menor preço
              </v-chip>
              <v-chip v-if="item.preco.emPromocao" color="primary" variant="flat" size="x-small" label :prepend-icon="mdiTagOutline">
                Promoção
              </v-chip>
            </div>
          </div>
        </li>
      </ul>
    </v-card-text>
  </v-card>
</template>

<style scoped>
/*
 * Cores validadas (contraste com o fundo do cartão e daltonismo): azul em destaque, cinza para as demais.
 * O v-card já leva a classe do tema; ":global(.v-theme--dark) .comparativo" viraria só ".v-theme--dark" no build.
 */
.comparativo {
  --marca-destaque: #0b57c2;
  --marca-contexto: #80868b;
}
.comparativo.v-theme--dark {
  --marca-destaque: #669df6;
  --marca-contexto: #68707a;
}

.faixa {
  margin: 20px 14px 4px;
}
.faixa__rotulos {
  position: relative;
  height: 20px;
}
.faixa__rotulo {
  position: absolute;
  bottom: 2px;
  font-weight: 600;
  white-space: nowrap;
  color: rgb(var(--v-theme-on-surface));
}
.faixa__pista {
  position: relative;
  height: 28px;
}
.faixa__trilho {
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  height: 4px;
  margin-top: -2px;
  border-radius: 2px;
  background: rgba(var(--v-theme-on-surface), 0.12);
}

/* Área de toque de 28 px; o ponto visível é menor, com um anel da cor do fundo. */
.marcador {
  position: absolute;
  top: 50%;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  transform: translate(-50%, -50%);
  cursor: default;
}
.marcador::after {
  content: '';
  position: absolute;
  inset: 0;
  margin: auto;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--marca-contexto);
  box-shadow: 0 0 0 2px rgb(var(--v-theme-surface));
  transition: transform 0.15s ease;
}
.marcador:hover::after,
.marcador:focus-visible::after {
  transform: scale(1.25);
}
.marcador--atual {
  z-index: 1;
}
.marcador--atual::after {
  width: 16px;
  height: 16px;
  background: var(--marca-destaque);
}

.faixa__extremos {
  display: flex;
  justify-content: space-between;
  margin: 2px -14px 0;
  font-variant-numeric: tabular-nums;
}

.lojas {
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}
.loja {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.loja__chave {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--marca-contexto);
}
.loja__chave--atual {
  background: var(--marca-destaque);
}
.loja__nome {
  flex: 1;
  min-width: 0;
}
.loja__titulo {
  font-weight: 500;
  overflow-wrap: anywhere;
}
.loja__valores {
  text-align: end;
}
.loja__preco {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* Esta loja: a linha inteira em destaque, como a linha selecionada de uma tabela. */
.loja--atual {
  margin-inline: -12px;
  padding-inline: 12px;
  border-radius: 12px;
  border-top-color: transparent;
  background: rgba(var(--v-theme-primary), 0.08);
}
.loja--atual + .loja {
  border-top-color: transparent;
}
.loja--atual .loja__titulo,
.loja--atual .loja__preco {
  font-weight: 700;
}
</style>
