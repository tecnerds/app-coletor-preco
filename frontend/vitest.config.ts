import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      await defineVitestProject({
        test: {
          name: 'nuxt',
          include: ['tests/{components,nuxt}/**/*.test.ts'],
          environment: 'nuxt',
          setupFiles: ['./tests/setup/happy-dom.ts'],
          environmentOptions: {
            nuxt: { domEnvironment: 'happy-dom' },
          },
          server: { deps: { inline: ['vuetify'] } },
        },
      }),
    ],
  },
})
