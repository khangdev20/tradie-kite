import { sql } from 'drizzle-orm'

// Aggregate over all invoices for the outer customer, independent of the history page.
// Drizzle strips qualifiers on single-table projections, so qualify the outer references
// explicitly. Historical PAID invoices may predate the paid_cents field.
export const customerPaid = sql<number>`(
  select coalesce(sum(case when i.status = 'PAID' then i.total_cents else i.paid_cents end), 0)
  from invoices i
  where i.org_id = "customers"."org_id" and i.customer_id = "customers"."id"
    and i.status in ('PAID', 'SENT', 'OVERDUE')
)`.mapWith(Number)

export const customerOwed = sql<number>`(
  select coalesce(sum(greatest(i.total_cents - i.paid_cents, 0)), 0)
  from invoices i
  where i.org_id = "customers"."org_id" and i.customer_id = "customers"."id"
    and i.status in ('SENT', 'OVERDUE')
)`.mapWith(Number)
