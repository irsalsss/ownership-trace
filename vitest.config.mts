import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { resolve } from 'node:path'

/**
 * Two projects, because this repo tests two different things in two different
 * environments and one `environment` field cannot serve both.
 *
 * `lib`   — Node. The data model: Cypher, mappers, path arithmetic, formatting.
 *           This is the half SCAFFOLD §4 called for and it stays the priority:
 *           the reviewer's doubt is about the graph, not about the DOM.
 * `components` — jsdom + Testing Library. Added deliberately after the fact, on
 *           the maintainer's call, reversing SCAFFOLD §4's "no component tests"
 *           and the do-not-install entry for `@testing-library/*` and `jsdom`.
 *           CLAUDE.md § Testing records the reversal so it is not a silent one.
 *
 * `loadEnv` is what makes the query tests real. They are guarded by
 * `describe.skipIf(!process.env.COGNODB_URI)`, and Vitest does not read
 * `.env.local` on its own — without this the suite runs the format test only
 * and reports green having proved nothing (research R13). Only the `lib`
 * project needs it; nothing under `components/` touches the driver.
 *
 * **`.mts`, not `.ts`.** There is no `"type": "module"` in `package.json`, so a
 * `.ts` config is loaded as CommonJS while its body is ESM — Vite warns about
 * exactly that, and the warning is a deprecation: `configLoader: 'native'` is
 * planned to become the default and will not accept the file at all. The two
 * ways out are this extension or `"type": "module"` at the root, and the second
 * one changes module resolution for every other `.js` config in the repo
 * (PostCSS in particular) to fix one file. Vitest resolves `vitest.config.mts`
 * without any further configuration.
 */
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: { '@': resolve(import.meta.dirname, '.') },
  },
  test: {
    projects: [
      {
        resolve: { alias: { '@': resolve(import.meta.dirname, '.') } },
        test: {
          name: 'lib',
          environment: 'node',
          include: ['{lib,scripts}/**/*.test.ts'],
          env: loadEnv(mode, process.cwd(), ''),
          testTimeout: 30_000,
        },
      },
      {
        resolve: { alias: { '@': resolve(import.meta.dirname, '.') } },
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['components/**/*.test.tsx'],
          setupFiles: ['./vitest.setup.ts'],
        },
      },
    ],
  },
}))
