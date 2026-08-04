import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

/**
 * Node-environment only, on purpose.
 *
 * SCAFFOLD §4: do not test React components. The reviewer's doubt is about the
 * data model, so tests prove the Cypher and the path arithmetic — nothing else.
 * There is deliberately no jsdom and no Testing Library in this repo.
 *
 * Query tests need a database. Point .env.local at the local Neo4j container
 * from SCAFFOLD §9 and run them there; keep them out of the default run if they
 * become slow.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['{lib,scripts}/**/*.test.ts'],
  },
  resolve: {
    alias: { '@': resolve(import.meta.dirname, '.') },
  },
})
