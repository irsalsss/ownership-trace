import neo4j, { type Driver } from 'neo4j-driver'
// Relative, per the import rule: same directory, and it keeps `npm run seed`
// working — `scripts/seed.ts` reaches this module through a standalone `tsx`
// process, outside the resolver that gives `@/…` its meaning.
import { MissingCredentialsError } from './errors'

let driver: Driver | undefined

export function getDriver(): Driver {
  if (!driver) {
    const { COGNODB_URI, COGNODB_USER, COGNODB_PASSWORD } = process.env
    if (!COGNODB_URI || !COGNODB_USER || !COGNODB_PASSWORD) {
      // A named class, not a plain Error: lib/errors.ts maps this to the 503 the
      // UI renders as DatabaseError, and it used to find it by matching the
      // first few words of this sentence. Reword the sentence freely now.
      throw new MissingCredentialsError(
        'Missing CognoDB credentials. Copy .env.example to .env.local.'
      )
    }
    driver = neo4j.driver(
      COGNODB_URI,
      neo4j.auth.basic(COGNODB_USER, COGNODB_PASSWORD),
      {
        maxConnectionPoolSize: 10,
        disableLosslessIntegers: true,
        connectionAcquisitionTimeout: 10_000,
        // The driver retries a transient failure for 30 seconds by default, so an
        // unreachable database made the graded 503 state take half a minute to
        // appear while the page sat on skeletons. Measured against a dead host:
        // 31 s before, ~5 s after. The client already retries a 503 at 2 s / 4 s /
        // 8 s (lib/query.ts), which is the layer where a paused free-tier instance
        // should be waited out — visibly, with a working retry, not by blocking a
        // request for thirty seconds (FR-030, R9).
        maxTransactionRetryTime: 4_000,
      }
    )
  }
  return driver
}

export async function read<T = Record<string, unknown>>(
  query: string,
  params: Record<string, unknown> = {}
): Promise<T[]> {
  const session = getDriver().session()
  try {
    const res = await session.executeRead(tx => tx.run(query, params))
    return res.records.map(r => r.toObject() as T)
  } finally {
    await session.close()
  }
}
