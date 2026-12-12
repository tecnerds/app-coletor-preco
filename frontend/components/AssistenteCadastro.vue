<script setup lang="ts">
import { mdiAlertCircle, mdiCheckCircle, mdiCloseCircle } from '@mdi/js'
import type { PassoCadastro } from '~/composables/useCompletarCadastro'
import type { AlteracaoCadastro, CampoRecusavel, PreviaCadastro } from '~/types/api'
import { descreverChecagens, ROTULOS_CAMPOS } from '~/utils/cadastro'
import { enderecoImagem } from '~/utils/imagem'

/**
 * Os 2 passos para completar o cadastro: confirmar a foto e, na mesma tela, conferir o código de barras lido
 * e o que será preenchido. Só apresenta: o estado e as ações ficam em useCompletarCadastro.
 */
const props = withDefaults(
  defineProps<{
    passo: PassoCadastro
    nomeProduto: string
    /** Já há foto da frente (identificação) para este produto. */
    temFoto: boolean
    fotografando?: boolean
    aviso?: string
    imagemPrevia?: string | null
    preparandoImagem?: boolean
    erroImagem?: string
    ean?: string
    previa?: PreviaCadastro | null
    conferindo?: boolean
    recusados?: CampoRecusavel[]
    salvando?: boolean
    erro?: string
  }>(),
  {
    fotografando: false,
    aviso: '',
    imagemPrevia: null,
    preparandoImagem: false,
    erroImagem: '',
    ean: '',
    previa: null,
    conferindo: false,
    recusados: () => [],
    salvando: false,
    erro: '',
  },
)

const emit = defineEmits<{
  foto: [arquivo: File]
  confirmarFoto: []
  ean: [codigo: string]
  lerDeNovo: []
  alternar: [campo: CampoRecusavel]
  salvar: []
  fechar: []
}>()

const NUMERO_DO_PASSO: Record<PassoCadastro, number> = { foto: 1, codigo: 2 }
const ICONES = { ok: mdiCheckCircle, alerta: mdiAlertCircle, erro: mdiCloseCircle }
const CORES = { ok: 'success', alerta: 'warning', erro: 'error' }
const ORIGENS = { leitor: 'leitor de código de barras', ia: 'sugestão da IA', repositor: 'foto do repositor' }

const checagens = computed(() =>
  props.previa ? descreverChecagens(props.previa.checagens, props.previa.produto.codigoBarrasErp) : [],
)
// O código de barras lido é a própria confirmação: só o resto pode ser desmarcado.
const recusavel = (alteracao: AlteracaoCadastro): alteracao is AlteracaoCadastro & { campo: CampoRecusavel } =>
  alteracao.campo !== 'ean'
const aceita = (campo: CampoRecusavel) => !props.recusados.includes(campo)
</script>

<template>
  <div>
    <p class="text-overline">Passo {{ NUMERO_DO_PASSO[passo] }} de 2</p>
    <v-alert v-if="erro" type="error" variant="tonal" class="mb-3">{{ erro }}</v-alert>

    <!-- Passo 1: a foto é deste produto. -->
    <template v-if="passo === 'foto'">
      <template v-if="!temFoto">
        <p class="mb-3">Fotografe a frente da embalagem de {{ nomeProduto }}, sobre uma superfície clara.</p>
        <BotaoFotografarProduto
          rotulo="Fotografar a frente"
          color="primary"
          block
          size="large"
          :carregando="fotografando"
          @foto="emit('foto', $event)"
        />
      </template>
      <template v-else>
        <v-alert v-if="aviso" type="warning" variant="tonal" class="mb-3">{{ aviso }}</v-alert>
        <template v-if="preparandoImagem">
          <v-skeleton-loader type="image" height="240" />
          <p class="text-body-2 text-medium-emphasis text-center mt-1">Preparando a foto para e-commerce...</p>
        </template>
        <v-img
          v-else-if="imagemPrevia"
          :src="enderecoImagem(imagemPrevia)"
          height="240"
          contain
          alt="Foto para e-commerce"
          class="rounded border"
        />
        <v-alert v-else-if="erroImagem" type="info" variant="tonal" class="mb-3">
          <p>{{ erroImagem }}</p>
        <p>O cadastro pode ser salvo sem a foto.</p>
        </v-alert>
        <p class="text-subtitle-1 font-weight-medium mt-3">{{ nomeProduto }}</p>
        <v-btn
          color="primary"
          block
          size="large"
          class="mt-3"
          :disabled="preparandoImagem"
          @click="emit('confirmarFoto')"
        >
          Sim, é este produto
        </v-btn>
        <BotaoFotografarProduto
          rotulo="Fotografar de novo"
          variant="text"
          block
          class="mt-1"
          :carregando="fotografando"
          @foto="emit('foto', $event)"
        />
      </template>
    </template>

    <!-- Passo 2: o código de barras lido e o que será preenchido; Salvar confirma o código. -->
    <template v-else>
      <v-alert v-if="erroImagem" type="info" variant="tonal" class="mb-3">
        <p>{{ erroImagem }}</p>
        <p>O cadastro pode ser salvo sem a foto.</p>
      </v-alert>
      <template v-if="!previa">
        <p class="mb-3">Escaneie o código de barras de {{ nomeProduto }}.</p>
        <v-progress-linear v-if="conferindo" indeterminate class="mb-3" />
        <LeitorCodigoBarras v-else @detectado="emit('ean', $event)" />
        <EanManual class="mt-3" @buscar="emit('ean', $event)" />
      </template>
      <template v-else>
        <p class="text-h5 font-weight-bold text-center mb-2">{{ ean }}</p>
        <v-list density="compact" class="mb-2">
          <v-list-item v-for="checagem in checagens" :key="checagem.texto" :title="checagem.texto">
            <template #prepend>
              <v-icon :icon="ICONES[checagem.situacao]" :color="CORES[checagem.situacao]" />
            </template>
          </v-list-item>
        </v-list>
        <v-alert v-if="previa.bloqueio" type="error" variant="tonal" class="mb-3">{{ previa.bloqueio }}</v-alert>

        <template v-if="previa.alteracoes.length === 0">
          <p class="mb-3">Nada para preencher: o cadastro já está completo.</p>
          <v-btn color="primary" block size="large" @click="emit('fechar')">Fechar</v-btn>
        </template>
        <template v-else>
          <p class="text-subtitle-2 font-weight-medium">Será preenchido</p>
          <v-list lines="two" class="mb-3">
            <v-list-item
              v-for="alteracao in previa.alteracoes"
              :key="alteracao.campo"
              :title="ROTULOS_CAMPOS[alteracao.campo]"
              :subtitle="ORIGENS[alteracao.origem]"
            >
              <template #prepend>
                <v-checkbox-btn
                  v-if="recusavel(alteracao)"
                  :model-value="aceita(alteracao.campo)"
                  @update:model-value="emit('alternar', alteracao.campo)"
                />
                <v-icon v-else :icon="mdiCheckCircle" color="success" class="me-2" />
              </template>
              <template #append>
                <v-img
                  v-if="alteracao.campo === 'imagem' && alteracao.valorNovo"
                  :src="enderecoImagem(alteracao.valorNovo)"
                  width="64"
                  height="64"
                  contain
                  alt=""
                />
                <span v-else class="font-weight-medium text-end">{{ alteracao.valorNovo }}</span>
              </template>
            </v-list-item>
          </v-list>
          <v-btn
            color="primary"
            block
            size="large"
            :disabled="!!previa.bloqueio"
            :loading="salvando"
            @click="emit('salvar')"
          >
            Salvar
          </v-btn>
        </template>
        <v-btn variant="text" block class="mt-1" @click="emit('lerDeNovo')">Ler de novo</v-btn>
      </template>
    </template>
  </div>
</template>
