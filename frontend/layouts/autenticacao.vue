<template>
  <v-main class="layout-autenticacao">
    <div class="layout-autenticacao__centro">
      <v-card class="layout-autenticacao__cartao pa-4 pa-sm-6" variant="flat" border>
        <slot />
      </v-card>
    </div>
  </v-main>
</template>

<style scoped>
.layout-autenticacao__centro {
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding:
    max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
    max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}
.layout-autenticacao__cartao {
  width: 100%;
  max-width: 420px;
}
@media (max-width: 599px) {
  .layout-autenticacao__cartao {
    max-width: none;
  }
}
</style>
