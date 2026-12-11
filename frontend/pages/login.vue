<script setup lang="ts">
import type { SubmitEventPromise } from 'vuetify'
import { mdiEye, mdiEyeOff } from '@mdi/js'
import { traduzirErroApi } from '~/utils/erros'
import { destinoSeguro } from '~/utils/redirecionamento'

definePageMeta({ layout: 'autenticacao' })

const route = useRoute()
const { entrar } = useAutenticacao()

const email = ref('')
const senha = ref('')
const mostrarSenha = ref(false)
const carregando = ref(false)
const erro = ref('')
const sessaoExpirou = computed(() => route.query.expirou === '1')

const regraObrigatoria = (valor: string) => !!valor?.trim() || 'Campo obrigatório'

async function enviar(evento: SubmitEventPromise) {
  const { valid } = await evento
  if (!valid) return
  erro.value = ''
  carregando.value = true
  try {
    await entrar(email.value.trim(), senha.value)
    await navigateTo(destinoSeguro(route.query.redirecionar))
  } catch (e) {
    const traduzido = traduzirErroApi(e)
    erro.value = traduzido.status === 401 ? 'E-mail ou senha incorretos' : traduzido.mensagem
  } finally {
    carregando.value = false
  }
}
</script>

<template>
  <h1 class="text-h5 font-weight-bold mb-4">Entrar</h1>

  <v-alert v-if="sessaoExpirou" type="info" variant="tonal" class="mb-4">
    Sua sessão expirou. Entre novamente.
  </v-alert>
  <v-alert v-if="erro" type="error" variant="tonal" class="mb-4">{{ erro }}</v-alert>

  <v-form @submit.prevent="enviar">
    <v-text-field
      v-model="email"
      label="E-mail"
      type="email"
      autocomplete="username"
      inputmode="email"
      :rules="[regraObrigatoria]"
    />
    <v-text-field
      v-model="senha"
      label="Senha"
      autocomplete="current-password"
      :type="mostrarSenha ? 'text' : 'password'"
      :append-inner-icon="mostrarSenha ? mdiEyeOff : mdiEye"
      :rules="[regraObrigatoria]"
      @click:append-inner="mostrarSenha = !mostrarSenha"
    />
    <v-btn type="submit" color="primary" size="large" block :loading="carregando" class="mt-2">
      Entrar
    </v-btn>
  </v-form>

  <p class="text-center mt-4">
    Não tem conta?
    <NuxtLink to="/cadastro">Cadastre-se</NuxtLink>
  </p>
</template>
