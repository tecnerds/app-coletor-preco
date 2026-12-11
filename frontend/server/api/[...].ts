// Repassa /api/** para a API (backend). O navegador fala só com o Nuxt, então não há CORS.
export default defineEventHandler((event) => proxyApi(event, useRuntimeConfig(event).apiUrl))
