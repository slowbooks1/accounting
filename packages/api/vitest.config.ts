import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    conditions: ['node'],
  },
  ssr: {
    noExternal: [],
    external: ['better-sqlite3'],
  },
})
