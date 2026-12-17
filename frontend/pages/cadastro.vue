<script setup lang="ts">
import type { SubmitEventPromise } from 'vuetify'
import { mdiEye, mdiEyeOff } from '@mdi/js'
import { traduzirErroApi } from '~/utils/erros'
import { PAGINA_INICIAL } from '~/utils/navegacao'

// Só cria a primeira conta, a do administrador. Depois dela a API recusa e diz para pedir a ele.
definePageMeta({ layout: 'autenticacao' })

const { cadastrar } = useAutenticacao()

const nome = ref('')
const email = ref('')
const senha = ref('')
const mostrarSenha = ref(false)
const carregando = ref(false)
const erro = ref('')
const errosCampos = ref<Record<string, string>>({})

const regraObrigatoria = (valor: string) => !!valor?.trim() || 'Campo obrigatório'
const regraSenha = (valor: string) => (valor?.length ?? 0) >= 8 || 'A senha deve ter no mínimo 8 caracteres'

async function enviar(evento: SubmitEventPromise) {
  const { valid } = await evento
  if (!valid) return
  erro.value = ''
  errosCampos.value = {}
  carregando.value = true
  try {
    await cadastrar({ nome: nome.value.trim(), email: email.value.trim(), senha: senha.value })
    await navigateTo(PAGINA_INICIAL)
  } catch (e) {
    const traduzido = traduzirErroApi(e)
    if (traduzido.status === 409) {
      errosCampos.value = { email: 'E-mail já cadastrado' }
    } else if (Object.keys(traduzido.campos).length > 0) {
      errosCampos.value = traduzido.campos
    } else {
      erro.value = traduzido.mensagem
    }
  } finally {
    carregando.value = false
  }
}
</script>

<template>
  <h1 class="text-h5 font-weight-bold mb-4">Criar conta</h1>

  <v-alert v-if="erro" type="error" variant="tonal" class="mb-4">{{ erro }}</v-alert>

  <v-form @submit.prevent="enviar">
    <v-text-field
      v-model="nome"
      label="Nome"
      autocomplete="name"
      :rules="[regraObrigatoria]"
      :error-messages="errosCampos.nome"
    />
    <v-text-field
      v-model="email"
      label="E-mail"
      type="email"
      autocomplete="username"
      inputmode="email"
      :rules="[regraObrigatoria]"
      :error-messages="errosCampos.email"
    />
    <v-text-field
      v-model="senha"
      label="Senha"
      autocomplete="new-password"
      hint="Mínimo de 8 caracteres"
      :type="mostrarSenha ? 'text' : 'password'"
      :append-inner-icon="mostrarSenha ? mdiEyeOff : mdiEye"
      :rules="[regraSenha]"
      :error-messages="errosCampos.senha"
      @click:append-inner="mostrarSenha = !mostrarSenha"
    />
    <v-btn type="submit" color="primary" size="large" block :loading="carregando" class="mt-2">
      Cadastrar
    </v-btn>
  </v-form>

  <p class="text-center mt-4">
    Já tem conta?
    <NuxtLink to="/login">Entrar</NuxtLink>
  </p>
</template>
