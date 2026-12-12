<script setup lang="ts">
// O produto, os preços nas lojas e Registrar preço ficam na tela Preço.
definePageMeta({
  redirect: (para) => ({ path: '/consultar', query: { produto: String(para.params.id) } }),
})
</script>

<template>
  <div />
</template>
