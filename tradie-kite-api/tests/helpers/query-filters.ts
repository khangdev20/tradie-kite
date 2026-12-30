import type { SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { expect } from 'vitest'

// Inspect the predicate sent to the database, including which value is bound
// to each column. Returning zero rows from a stub alone cannot prove scope.
export function expectEqualities(where: SQL, table: string, expected: Record<string, string | number>) {
  const { sql, params } = new PgDialect().sqlToQuery(where)
  const terms = sql.replace(/^\((.*)\)$/, '$1').split(' and ')
  expect(terms).toHaveLength(Object.keys(expected).length)
  for (const [column, value] of Object.entries(expected)) {
    const bind = params.indexOf(value) + 1
    expect(bind, `Missing value for ${table}.${column}`).toBeGreaterThan(0)
    expect(terms).toContain(`"${table}"."${column}" = $${bind}`)
  }
}
