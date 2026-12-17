<script setup lang="ts">
import { mdiArrowLeft } from '@mdi/js'
import { corDoSaldo, formatarSaldo } from '~/utils/saldo'

definePageMeta({ middleware: 'loja-selecionada' })

const route = useRoute()
const { produto, itens, temMais, carregando, naoEncontrado, erro, saldoAtual, carregar, carregarMais } = useExtrato()

/** O saldo do cabeçalho acompanha o movimento mais recente do extrato. */
const saldo = computed(() => produto.value && { ...produto.value, saldo: saldoAtual.value ?? '0' })

onMounted(() => carregar(Number(route.params.produtoId)))
</script>

<template>
  <div>
    <v-btn variant="text" to="/estoque" :prepend-icon="mdiArrowLeft" size="large" class="mb-2">Voltar</v-btn>

    <v-progress-linear v-if="carregando" indeterminate class="mb-4" />

    <v-alert v-if="naoEncontrado" type="warning" variant="tonal" class="mb-4">Produto não encontrado</v-alert>
    <v-alert v-else-if="erro" type="error" variant="tonal" class="mb-4">{{ erro }}</v-alert>

    <template v-if="produto">
      <v-card variant="tonal" class="cabecalho-produto mb-4">
        <v-card-item>
          <v-card-title class="text-wrap">{{ produto.nome }}</v-card-title>
          <v-card-subtitle>{{ produto.ean ?? `Cód. ${produto.codigoLoja ?? '—'}` }}</v-card-subtitle>
        </v-card-item>
        <v-card-text v-if="saldo" class="text-h5 pt-0" :class="corDoSaldo(saldo)">
          {{ formatarSaldo(saldo) }}
        </v-card-text>
      </v-card>

      <v-list v-if="itens.length > 0" lines="two" border rounded>
        <ItemExtrato v-for="movimento in itens" :key="movimento.id" :item="movimento" :unidade="produto.unidade" />
      </v-list>
      <p v-else-if="!carregando" class="text-medium-emphasis text-center py-8">Nenhum movimento neste produto</p>

      <v-btn v-if="temMais" block size="large" variant="tonal" class="mt-4" :loading="carregando" @click="carregarMais">
        Carregar mais
      </v-btn>
    </template>
  </div>
</template>
