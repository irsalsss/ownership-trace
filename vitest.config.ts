import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { resolve } from 'node:path'

/**
 * Node-environment only, on purpose.
 *
 * SCAFFOLD §4: do not test React components. The reviewer's doubt is about the
 * data model, so tests prove the Cypher and the path arithmetic — nothing else.
 * There is deliberately no jsdom and no Testing Library in this repo.
 *
 * `loadEnv` is what makes the query tests real. They are guarded by
 * `describe.skipIf(!process.env.COGNODB_URI)`, and Vitest does not read
 * `.env.local` on its own — without this the suite runs the format test only
 * and reports green having proved nothing (research R13).
 */
export default defineConfig(({ mode }) => ({
  test: {
    environment: 'node',
    include: ['{lib,scripts}/**/*.test.ts'],
    env: loadEnv(mode, process.cwd(), ''),
    testTimeout: 30_000,
  },
  resolve: {
    alias: { '@': resolve(import.meta.dirname, '.') },
  },
}))
