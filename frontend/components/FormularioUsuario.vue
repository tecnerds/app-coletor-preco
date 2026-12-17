<script setup lang="ts">
import type { SubmitEventPromise } from 'vuetify'
import type { NovoUsuario } from '~/types/api'

defineProps<{
  erros: Record<string, string>
  carregando: boolean
}>()

const emit = defineEmits<{ salvar: [dados: NovoUsuario] }>()

const nome = ref('')
const email = ref('')
const senha = ref('')
const administrador = ref(false)

const regraObrigatoria = (valor: string) => !!valor?.trim() || 'Campo obrigatório'
const regraSenha = (valor: string) => (valor?.length ?? 0) >= 8 || 'A senha deve ter no mínimo 8 caracteres'

async function enviar(evento: SubmitEventPromise) {
  const { valid } = await evento
  if (!valid) return
  emit('salvar', {
    nome: nome.value.trim(),
    email: email.value.trim(),
    senha: senha.value,
    perfil: administrador.value ? 'admin' : 'repositor',
  })
}
</script>

<template>
  <v-form @submit.prevent="enviar">
    <v-text-field v-model="nome" name="nome" label="Nome" autocomplete="off" :rules="[regraObrigatoria]" :error-messages="erros.nome" />
    <v-text-field
      v-model="email"
      name="email"
      label="E-mail"
      type="email"
      inputmode="email"
      autocomplete="off"
      :rules="[regraObrigatoria]"
      :error-messages="erros.email"
    />
    <!-- Visível de propósito: o administrador precisa passar a senha para a pessoa. -->
    <v-text-field
      v-model="senha"
      name="senha"
      label="Senha"
      hint="Mínimo de 8 caracteres. Passe para a pessoa: ela entra com o e-mail e esta senha."
      persistent-hint
      autocomplete="new-password"
      class="mb-2"
      :rules="[regraSenha]"
      :error-messages="erros.senha"
    />
    <v-checkbox
      v-model="administrador"
      label="Administrador: cria contas e exclui coletas de qualquer pessoa"
      color="primary"
      density="comfortable"
      hide-details
      class="mb-2"
    />
    <v-btn type="submit" color="primary" size="large" block :loading="carregando">Criar conta</v-btn>
  </v-form>
</template>
