<script setup lang="ts">
import type { PreviaNfce } from '~/types/nfce'

const props = defineProps<{ previa: PreviaNfce }>()

const totais = computed(() => [
  { rotulo: 'Notas novas', valor: props.previa.notas.novas },
  { rotulo: 'Canceladas no lote', valor: props.previa.notas.canceladas },
  { rotulo: 'Já importadas', valor: props.previa.notas.jaImportadas },
  { rotulo: 'Cancelamentos de notas já importadas', valor: props.previa.notas.cancelamentosDeImportadas },
  { rotulo: 'Valor total', valor: formatarPreco(props.previa.valorTotal) },
  { rotulo: 'Itens', valor: props.previa.itens },
  { rotulo: 'Produtos do cadastro', valor: props.previa.produtos.existentes },
  { rotulo: 'Produtos novos', valor: props.previa.produtos.novos },
  { rotulo: 'NCMs preenchidos', valor: props.previa.ncmsPreenchidos },
])

/** { serie: 22, de: 16781, ate: 16781 } → 'série 22: 16781'; faixa → 'série 1: de 1003 a 1010'. */
function descreverFaltando(f: PreviaNfce['numerosFaltando'][number]) {
  return f.de === f.ate ? `série ${f.serie}: ${f.de}` : `série ${f.serie}: de ${f.de} a ${f.ate}`
}
</script>

<template>
  <div>
    <p v-if="previa.cnpjEmitente" class="mb-1">
      CNPJ do emitente: <strong>{{ formatarCnpj(previa.cnpjEmitente) }}</strong>
    </p>
    <v-alert v-if="previa.cnpjEmitente && previa.cnpjNovoNaLoja" type="info" variant="tonal" density="compact" class="mb-2">
      Este CNPJ será gravado na loja.
    </v-alert>
    <p v-if="previa.periodo" class="mb-2">
      Período: {{ formatarDiaIso(previa.periodo.inicio) }} a {{ formatarDiaIso(previa.periodo.fim) }}
    </p>

    <v-row dense class="mb-4">
      <v-col v-for="total in totais" :key="total.rotulo" cols="6" sm="4">
        <v-card variant="tonal" height="100%">
          <v-card-text class="text-center">
            <div class="text-h6">{{ total.valor }}</div>
            <div class="text-caption">{{ total.rotulo }}</div>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <v-expansion-panels
      v-if="previa.eansRecuperados.length || previa.divergencias.length || previa.numerosFaltando.length || previa.ignorados.length || previa.avisos.length"
      multiple
      class="mb-4"
    >
      <v-expansion-panel v-if="previa.eansRecuperados.length" eager :title="`EANs que voltam ao cadastro (${previa.eansRecuperados.length})`">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item
              v-for="p in previa.eansRecuperados"
              :key="p.produtoId"
              :title="`${p.codigo} · ${p.nome}`"
              :subtitle="`EAN ${p.ean}`"
            />
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>

      <v-expansion-panel v-if="previa.divergencias.length" eager :title="`Divergências de EAN (${previa.divergencias.length})`">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item
              v-for="d in previa.divergencias"
              :key="`${d.produtoId}-${d.ean}`"
              :title="`${d.codigo} · ${d.nome}`"
              :subtitle="`EAN ${d.ean} · ${d.motivo}`"
            />
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>

      <v-expansion-panel v-if="previa.numerosFaltando.length" eager title="Números faltando">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item v-for="f in previa.numerosFaltando" :key="`${f.serie}-${f.de}`" :title="descreverFaltando(f)" />
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>

      <v-expansion-panel v-if="previa.ignorados.length" eager :title="`Arquivos ignorados (${previa.ignorados.length})`">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item v-for="(i, n) in previa.ignorados" :key="n" :title="i.arquivo" :subtitle="i.motivo" />
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>

      <v-expansion-panel v-if="previa.avisos.length" eager :title="`Avisos (${previa.avisos.length})`">
        <v-expansion-panel-text>
          <v-list density="compact">
            <v-list-item v-for="(a, n) in previa.avisos" :key="n" :title="a.arquivo" :subtitle="a.mensagem" />
          </v-list>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>
