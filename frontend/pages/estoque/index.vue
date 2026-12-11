<script setup lang="ts">
import { mdiClipboardCheckOutline, mdiFileUploadOutline, mdiMagnify, mdiPackageDown, mdiPackageVariantClosed } from '@mdi/js'
import type { FiltroSituacao } from '~/composables/useEstoque'

definePageMeta({ middleware: 'loja-selecionada' })

const { mobile } = useDisplay()
const { loja, ehPropria } = useLojaAtual()
const { itens, temMais, carregando, marcando, erro, carregar, carregarMais, buscar, filtrarPorSituacao, marcarLojaComoPropria } =
  useEstoque()

const busca = ref('')
const filtro = ref<FiltroSituacao | 'todos'>('todos')

onMounted(() => {
  if (ehPropria.value) void carregar()
})

async function marcarComoPropria() {
  await marcarLojaComoPropria()
  if (ehPropria.value) await carregar()
}

function aoFiltrar(valor: FiltroSituacao | 'todos') {
  void filtrarPorSituacao(valor === 'todos' ? null : valor)
}
</script>

<template>
  <div v-if="loja">
    <template v-if="!ehPropria">
      <h1 class="text-h5 font-weight-bold mb-4">Estoque</h1>
      <v-alert type="info" variant="tonal" class="mb-4">
        Estoque só existe para loja própria
        <template #text>
          <div class="d-flex ga-2 mt-2" :class="mobile ? 'flex-column' : 'flex-row'">
            <v-btn color="primary" size="large" :block="mobile" :loading="marcando" @click="marcarComoPropria">
              Marcar {{ loja.nome }} como loja própria
            </v-btn>
            <v-btn variant="tonal" size="large" :block="mobile" to="/loja">Trocar loja</v-btn>
          </div>
        </template>
      </v-alert>
      <v-alert v-if="erro" type="error" variant="tonal" class="mb-4">{{ erro }}</v-alert>
    </template>

    <template v-else>
      <h1 class="text-h5 font-weight-bold mb-4">Estoque · {{ loja.nome }}</h1>

      <div class="d-flex ga-2 mb-4" :class="mobile ? 'flex-column' : 'flex-row'">
        <v-btn color="primary" size="large" :block="mobile" :prepend-icon="mdiPackageDown" to="/estoque/entrada">Entrada</v-btn>
        <v-btn color="primary" variant="tonal" size="large" :block="mobile" :prepend-icon="mdiClipboardCheckOutline" to="/estoque/inventario">
          Inventário
        </v-btn>
        <v-btn variant="tonal" size="large" :block="mobile" :prepend-icon="mdiFileUploadOutline" to="/estoque/importar">
          Importar vendas
        </v-btn>
      </div>

      <v-text-field
        v-model="busca"
        label="Buscar por nome ou EAN"
        :prepend-inner-icon="mdiMagnify"
        clearable
        hide-details
        class="mb-2"
        @update:model-value="buscar($event ?? '')"
      />

      <v-chip-group v-model="filtro" mandatory selected-class="text-primary" class="mb-2" @update:model-value="aoFiltrar">
        <v-chip value="todos" size="large" filter>Todos</v-chip>
        <v-chip value="negativo" size="large" filter>Negativos</v-chip>
        <v-chip value="zerado" size="large" filter>Zerados</v-chip>
      </v-chip-group>

      <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="carregar" />
      <v-skeleton-loader v-if="carregando && itens.length === 0" type="list-item-two-line@5" class="mb-4" aria-label="Carregando" />
    <v-progress-linear v-else-if="carregando" indeterminate class="mb-4" />

      <v-list v-if="itens.length > 0" lines="two" border rounded>
        <ItemSaldo
          v-for="saldo in itens"
          :key="saldo.produtoId"
          :saldo="saldo"
          @click="navigateTo(`/estoque/${saldo.produtoId}`)"
        />
      </v-list>
      <EstadoVazio
        v-else-if="!carregando && !erro"
        :icone="mdiPackageVariantClosed"
        mensagem="Nenhum movimento ainda."
        dica="Importe vendas ou faça o inventário."
      />

      <v-btn v-if="temMais" block size="large" variant="tonal" class="mt-4" :loading="carregando" @click="carregarMais">
        Carregar mais
      </v-btn>
    </template>
  </div>
</template>
