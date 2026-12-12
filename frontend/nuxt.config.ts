import { resolverApiUrl } from './utils/api-url'

export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  ssr: false,
  devtools: { enabled: false },
  devServer: { port: 3001 },
  modules: ['vuetify-nuxt-module'],
  css: ['~/assets/css/global.css'],
  runtimeConfig: {
    // Destino do proxy /api (server/api/[...].ts). Em produção, pode ser trocado com API_URL.
    apiUrl: resolverApiUrl(process.env.API_URL),
  },
  app: {
    head: {
      htmlAttrs: { lang: 'pt-BR' },
      title: 'Coletor de Preço',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#1565C0' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: 'Coletor' },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/icones/apple-touch-icon.png' },
      ],
    },
  },
  vuetify: {
    moduleOptions: {},
    vuetifyOptions: {
      display: { mobileBreakpoint: 'md' },
      icons: { defaultSet: 'mdi-svg' },
      defaults: {
        VBtn: { rounded: 'lg', style: 'text-transform: none; letter-spacing: 0;' },
        VTextField: { variant: 'outlined', density: 'comfortable' },
        VCombobox: { variant: 'outlined', density: 'comfortable' },
        VSelect: { variant: 'outlined', density: 'comfortable' },
        VCard: { rounded: 'lg' },
        VList: { rounded: 'lg' },
      },
      theme: {
        defaultTheme: 'system',
        themes: {
          light: {
            colors: {
              primary: '#0B57C2',
              secondary: '#455A64',
              background: '#F4F6FA',
              surface: '#FFFFFF',
              success: '#1B7F3B',
              warning: '#B45309',
              error: '#B3261E',
            },
          },
          dark: {
            colors: {
              primary: '#8AB4F8',
              secondary: '#B0BEC5',
              background: '#101418',
              surface: '#1A2027',
              success: '#6FCF8E',
              warning: '#F2B35B',
              error: '#F2B8B5',
            },
          },
        },
      },
    },
  },
})
