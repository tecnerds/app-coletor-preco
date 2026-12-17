// Só no desenvolvimento (nuxt dev): repassa /api/** para a API, então não há CORS.
// Em produção não há servidor do Nuxt: o backend entrega o app gerado e responde em /api.
export default defineEventHandler((event) => proxyApi(event, useRuntimeConfig(event).apiUrl))
