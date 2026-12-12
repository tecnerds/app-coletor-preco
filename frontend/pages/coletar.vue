<script setup lang="ts">
// Registrar preço passou para a tela Preço. Com ?ean=, ela já abre o produto pelo código.
definePageMeta({
  redirect: (para) => ({
    path: '/consultar',
    query: typeof para.query.ean === 'string' ? { ean: para.query.ean } : {},
  }),
})
</script>

<template>
  <div />
</template>
