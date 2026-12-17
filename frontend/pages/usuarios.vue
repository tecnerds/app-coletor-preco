<script setup lang="ts">
import { mdiAccountCircle, mdiAccountOff, mdiArrowLeft, mdiPlus } from '@mdi/js'
import type { AlteracaoUsuario, NovoUsuario, Usuario } from '~/types/api'

definePageMeta({ middleware: 'somente-admin' })

const { usuario: eu } = useAutenticacao()
const { usuarios, carregando, salvando, erro, erros, mensagemErro, carregar, criar, alterar, limparErros } = useUsuarios()

const criando = ref(false)
const alterando = ref(false)
const escolhido = ref<Usuario | null>(null)

onMounted(carregar)

function abrirNova() {
  limparErros()
  criando.value = true
}

// A própria conta fica de fora: ninguém se desativa por engano.
function abrirConta(conta: Usuario) {
  if (conta.id === eu.value?.id) return
  limparErros()
  escolhido.value = conta
  alterando.value = true
}

async function aoCriar(dados: NovoUsuario) {
  if (await criar(dados)) criando.value = false
}

async function aoAlterar(dados: AlteracaoUsuario) {
  if (escolhido.value && (await alterar(escolhido.value.id, dados))) alterando.value = false
}
</script>

<template>
  <div class="pagina-estreita">
    <v-btn variant="text" :prepend-icon="mdiArrowLeft" to="/perfil" class="mb-2">Voltar</v-btn>
    <div class="d-flex align-center ga-2 mb-4">
      <h1 class="text-h5 font-weight-bold flex-grow-1">Usuários</h1>
      <v-btn color="primary" size="large" :prepend-icon="mdiPlus" @click="abrirNova">Nova conta</v-btn>
    </div>

    <AlertaErro v-if="erro" :mensagem="erro" @tentar-novamente="carregar" />
    <v-skeleton-loader v-if="carregando && usuarios.length === 0" type="list-item-two-line@3" class="mb-4" aria-label="Carregando" />

    <v-list v-if="usuarios.length > 0" lines="two" border rounded>
      <v-list-item
        v-for="conta in usuarios"
        :key="conta.id"
        :title="conta.nome"
        :subtitle="conta.email"
        :prepend-icon="conta.ativo ? mdiAccountCircle : mdiAccountOff"
        :link="conta.id !== eu?.id"
        min-height="64"
        @click="abrirConta(conta)"
      >
        <template #append>
          <div class="d-flex flex-wrap justify-end ga-1">
            <v-chip v-if="conta.id === eu?.id" size="small" label>Você</v-chip>
            <v-chip v-if="conta.perfil === 'admin'" size="small" color="primary" label>Administrador</v-chip>
            <v-chip v-if="!conta.ativo" size="small" color="error" label>Desativada</v-chip>
          </div>
        </template>
      </v-list-item>
    </v-list>

    <FolhaAcao v-model="criando" titulo="Nova conta">
      <v-alert v-if="mensagemErro" type="error" variant="tonal" class="mb-3">{{ mensagemErro }}</v-alert>
      <FormularioUsuario v-if="criando" :erros="erros" :carregando="salvando" @salvar="aoCriar" />
    </FolhaAcao>

    <FolhaAcao v-model="alterando" :titulo="escolhido?.nome ?? ''">
      <v-alert v-if="mensagemErro" type="error" variant="tonal" class="mb-3">{{ mensagemErro }}</v-alert>
      <div v-if="escolhido" class="d-flex flex-column ga-2">
        <template v-if="escolhido.ativo">
          <v-btn
            size="large"
            variant="tonal"
            block
            :disabled="salvando"
            @click="aoAlterar({ perfil: escolhido.perfil === 'admin' ? 'repositor' : 'admin' })"
          >
            {{ escolhido.perfil === 'admin' ? 'Tornar repositor' : 'Tornar administrador' }}
          </v-btn>
          <v-btn size="large" variant="tonal" color="error" block :disabled="salvando" @click="aoAlterar({ ativo: false })">
            Desativar conta
          </v-btn>
          <p class="text-body-2 text-medium-emphasis">
            Conta desativada perde o acesso na hora. Os preços que ela registrou continuam.
          </p>
        </template>
        <v-btn v-else size="large" color="primary" block :loading="salvando" @click="aoAlterar({ ativo: true })">
          Reativar conta
        </v-btn>
      </div>
    </FolhaAcao>
  </div>
</template>

<style scoped>
.pagina-estreita {
  max-width: 720px;
  margin-inline: auto;
}
</style>
