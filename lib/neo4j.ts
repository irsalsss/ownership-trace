import neo4j, { type Driver } from 'neo4j-driver'

let driver: Driver | undefined

export function getDriver(): Driver {
  if (!driver) {
    const { COGNODB_URI, COGNODB_USER, COGNODB_PASSWORD } = process.env
    if (!COGNODB_URI || !COGNODB_USER || !COGNODB_PASSWORD) {
      throw new Error('Missing CognoDB credentials. Copy .env.example to .env.local.')
    }
    driver = neo4j.driver(
      COGNODB_URI,
      neo4j.auth.basic(COGNODB_USER, COGNODB_PASSWORD),
      {
        maxConnectionPoolSize: 10,
        disableLosslessIntegers: true,
        connectionAcquisitionTimeout: 10_000,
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
