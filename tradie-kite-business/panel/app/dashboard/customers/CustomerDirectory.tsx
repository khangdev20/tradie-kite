"use client";

import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { DataRow, DataTable } from "../../../components/data-table";
import { Group } from "../../../components/ui/card";
import { SearchInput } from "../../../components/ui/input";
import { Segmented } from "../../../components/ui/radio-group";
import { FieldLabel } from "../../../components/ui/field";
import { Textarea } from "../../../components/ui/textarea";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useSearchParams } from "next/navigation";
import { DashboardPage, DetailPanel, Icon, cn, focusRing, type Column } from "@tradiemate/ui";
import { useCustomers, useCustomer, useCustomerJobs, useSaveCustomerNotes } from "../../../lib/queries/facade";
import { toCustomerRow, toCustomerHistoryRow, type CustomerRow } from "../../../lib/adapters/customers";
import { FormDialog, useIntentKey } from "../../../components/form-dialog";
import { NewJobButton } from "../../../components/new-job";
import { useCustomerSearch } from "../../../components/customer-picker";
import { NewCustomer } from "./NewCustomer";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";
import { formatAUD } from "../../../lib/format";
import { useMediaQuery } from "../../../lib/use-media-query";
import { usePanelSession } from "../../panel-session";

// Client-side filters over the loaded rows. "Owing" is server-side (ADR-0042 B2), handled separately.
const filters = {
  All: () => true,
  "From website": (c: CustomerRow) => c.source === "WEBSITE",
  Repeat: (c: CustomerRow) => c.jobs >= 3,
};
type Filter = keyof typeof filters;

const spentColumn: Column = { header: "Spent", numeric: true, width: 98 };
const owingColumn: Column = { header: "Owing", numeric: true, width: 98 };
const baseColumns: Column[] = [
  { header: "Customer" },
  { header: "Source", width: 96 },
  { header: "Jobs", numeric: true, width: 60 },
  { header: "Last job", width: 84 },
];

export function CustomerDirectory() {
  const customer = useSearchParams().get("customer");
  return <Directory key={customer === null ? 'list' : 'linked-' + customer} linkedCustomer={customer} />;
}

function Directory({ linkedCustomer }: { linkedCustomer: string | null }) {
  // Managers see no money (ADR-0042 D11): Business sends `spentCents: null`; money columns are dropped.
  const showMoney = usePanelSession().role === "owner";
  const stacked = useMediaQuery("(width < 80rem)");
  const compact = useMediaQuery("(width < 64rem)");
  const list = useRef<HTMLDivElement>(null);
  const previousRow = useRef<HTMLElement | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  // "Owing" filters on the server so paging over a large book stays correct (ADR-0042 B2).
  const [owingOnly, setOwingOnly] = useState(false);
  const { query, setQuery, search, searching } = useCustomerSearch();
  const customers = useCustomers(owingOnly && showMoney, search);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const details = useRef<HTMLDivElement>(null);
  const focusDetail = useRef(linkedCustomer !== null);
  const columns = showMoney
    ? [...baseColumns.slice(0, 3), owingColumn, spentColumn, baseColumns[3]!]
    : baseColumns;
  // Explicit selections are identities, never positional fallbacks into the current list.
  const [selection, setSelection] = useState<string | null>(linkedCustomer);
  const rows = searching ? [] : customers.items.map((c) => toCustomerRow(c));
  const visible = rows.filter(filters[filter]);
  const selectedId = selection ?? (stacked ? undefined : visible[0]?.id);
  const detailOnly = stacked && selection !== null;
  const filtered = !!search || filter !== "All" || owingOnly;
  const showEmpty = !searching && !!customers.data && !customers.error && !visible.length;
  const invalidId = selectedId !== undefined && !z.string().uuid().safeParse(selectedId).success;
  const detail = useCustomer(invalidId ? undefined : selectedId);
  const mismatched = !!detail.data && detail.data.id !== selectedId;
  const selectedRow = detail.data && !detail.error && !mismatched && !invalidId
    ? toCustomerRow(detail.data, detail.data) : undefined;

  useEffect(() => {
    if (focusDetail.current && details.current && !detail.isLoading) {
      focusDetail.current = false;
      details.current.focus();
    }
  }, [selectedId, detail.isLoading, creating]);

  function selectCustomer(id: string) {
    if (document.activeElement instanceof HTMLElement && list.current?.contains(document.activeElement)) {
      previousRow.current = document.activeElement;
    }
    focusDetail.current = true;
    if (id === selectedId) details.current?.focus();
    setSelection(id);
    setNotice("");
  }

  function clearSelection() {
    setSelection(null);
    focusDetail.current = false;
    setNotice("");
  }

  function backToList() {
    clearSelection();
    requestAnimationFrame(() => {
      const target = previousRow.current?.isConnected ? previousRow.current : list.current;
      target?.focus();
    });
  }

  function clearFilters() {
    clearSelection();
    setQuery("");
    setFilter("All");
    setOwingOnly(false);
    list.current?.querySelector("input")?.focus();
  }

  return (
    <DashboardPage
      currentHref="/dashboard/customers"
      title="Customers"
      actions={!detailOnly && <Button className="min-h-12!" icon="plus" onClick={() => setCreating(true)}>Add customer</Button>}
    >
      {creating && <NewCustomer onClose={() => setCreating(false)} onCreated={(id) => {
        setCreating(false);
        setQuery("");
        setFilter("All");
        setOwingOnly(false);
        selectCustomer(id);
        setNotice("Customer added.");
      }} />}
      <p role="status" className="mb-3 text-[13px] text-tm-cta empty:hidden">{notice}</p>
      <div className="flex flex-col items-start gap-4 xl:flex-row">
        <div hidden={detailOnly} ref={list} tabIndex={-1} className="w-full min-w-0 flex-1 scroll-mt-32 space-y-3">
          <h2 className="sr-only">Customer directory</h2>
          <div className="flex flex-wrap items-center gap-2 [&_.tm-search]:w-full! sm:[&_.tm-search]:w-[230px]!">
            <SearchInput type="search" className="min-h-11! w-full text-base! sm:text-sm!" maxLength={200} label="Search customers" placeholder="Name, suburb or phone"
              value={query} onChange={(event) => { clearSelection(); setQuery(event.target.value); }} />
            <Segmented
              label="Customer filters"
              className="mb-0! w-fit max-w-full flex-wrap! [&_button]:min-h-11! [&_button]:px-2! [&_button]:text-[13px]!"
              options={(Object.keys(filters) as Filter[]).map((label) => ({
                value: label,
                label,
              }))}
              value={filter}
              onChange={(value) => { clearSelection(); setFilter(value); }}
            />
            {showMoney ? (
              <Button unstyled
                type="button"
                aria-pressed={owingOnly}
                data-on={owingOnly}
                onClick={() => { clearSelection(); setOwingOnly((v) => !v); }}
                className={cn(
                  "tm-chip inline-flex min-h-11! items-center gap-2 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
                  owingOnly ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
                  focusRing,
                )}
              >
                Owing
              </Button>
            ) : null}
          </div>
          {filter !== "All" && customers.hasNextPage && !!visible.length && (
            <p className="text-[13px] text-tm-os-muted">“{filter}” applies to loaded customers. Load more to see other matches.</p>
          )}
          {(searching || customers.isLoading) && <LoadingState label="Loading customers" />}
          {!searching && customers.error && <ErrorState message={customers.error.message} onRetry={() => customers.refetch()} />}
          {!!visible.length && (compact ? (
            <Group as="div">
              <ul aria-label="Customers" className="divide-y divide-tm-os-row-line">
                {visible.map((customer) => (
                  <li key={customer.id}>
                    <Button unstyled className={cn("flex w-full items-center gap-3 p-3 text-left hover:bg-tm-os-row-hover focus-visible:-outline-offset-2!", focusRing)}
                      onClick={() => selectCustomer(customer.id)}>
                      <Avatar name={customer.name} tone="soft" size={40} />
                      <span className="grid min-w-0 flex-1 gap-0.5 text-[13px] leading-5 wrap-anywhere text-tm-os-muted">
                        <span className="text-[15px] font-semibold text-tm-ink">{customer.name}</span>
                        <span>{[customer.suburb, customer.phone].filter(Boolean).join(" · ")}</span>
                        <span>{customer.jobs} {customer.jobs === 1 ? "job" : "jobs"}
                          {showMoney && !!customer.owedCents && (
                            <span className={customer.overdueCents ? "font-medium text-tm-danger-text" : ""}> · {formatAUD(customer.owedCents)} owing</span>
                          )}
                        </span>
                      </span>
                      <Icon name="chevronRight" size={16} aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            </Group>
          ) : (
            <Group as="div">
              <DataTable columns={columns} label="Customers" className="tm-rows-44 table-fixed [&_td]:wrap-anywhere [&_th]:text-[13px]!">
                {visible.map((customer) => (
                  <DataRow key={customer.id} columns={columns} selected={selectedId === customer.id} onSelect={() => selectCustomer(customer.id)}
                    cells={[
                      <span className="flex min-w-0 items-center gap-2.5 py-2.5" key={customer.id}>
                        <Avatar name={customer.name} tone="soft" size={28} />
                        <span className="min-w-0">
                          <span className="block wrap-anywhere text-[14px] font-medium leading-5">{customer.name}</span>
                          <span className="block wrap-anywhere text-[13px] leading-[18px] text-tm-os-muted">{customer.suburb || customer.phone}</span>
                        </span>
                      </span>,
                      <span className="text-tm-os-muted" key="source">{customer.sourceLabel}</span>,
                      customer.jobs,
                      ...(showMoney ? [
                        <span key="owing" className={customer.overdueCents ? "font-medium text-tm-danger-text" : "text-tm-os-muted"}>
                          {customer.owedCents ? formatAUD(customer.owedCents) : "–"}
                        </span>,
                        customer.spent != null ? formatAUD(Math.round(customer.spent * 100)) : "–",
                      ] : []),
                      <span className="text-tm-os-muted" key="last">{customer.last}</span>,
                    ]} />
                ))}
              </DataTable>
            </Group>
          ))}
          {showEmpty && (
            filtered ? (
              <EmptyState
                title={customers.hasNextPage ? "No matches in the customers loaded so far" : "No customers match"}
                message={customers.hasNextPage ? "Load more customers to check the next page." : "Try another name, suburb or phone number."}
                action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
              />
            ) : (
              <EmptyState title="No customers yet" message="Select Add customer to save a name and phone number. You can then book a job from their profile." />
            )
          )}
          {customers.data && !searching && (visible.length > 0 || customers.hasNextPage) ? (
            <LoadMore loaded={visible.length} noun="customers" hasMore={!!customers.hasNextPage}
              loading={customers.isFetchingNextPage} onLoadMore={() => { void customers.fetchNextPage(); }} />
          ) : null}
        </div>
        {selectedId !== undefined && (
          <DetailPanel label="Customer details" className="xl:w-[324px]!">
            <div ref={details} tabIndex={-1} className={cn("scroll-mt-32 rounded-tm-os-card", focusRing)}>
              {detailOnly && (
                <Button icon="chevronLeft" variant="secondary" className="mb-3" onClick={backToList}>Back to customers</Button>
              )}
              {detail.isLoading ? <LoadingState label="Loading customer" /> : null}
              {invalidId || mismatched || detail.error ? (
                <ErrorState message="Couldn’t open this customer. Check the link or choose a customer from the list."
                  onRetry={invalidId ? undefined : () => detail.refetch()} />
              ) : null}
              {selectedRow && <CustomerDetails key={selectedRow.id} customer={selectedRow}
                address={detail.data?.address} showMoney={showMoney} onAction={() => setSelection(selectedRow.id)} />}
            </div>
          </DetailPanel>
        )}
      </div>
    </DashboardPage>
  );
}

function CustomerDetails({ customer, address, showMoney, onAction }: {
  customer: CustomerRow; address?: string | null; showMoney: boolean; onAction: () => void;
}) {
  const { timezone } = usePanelSession();
  const history = useCustomerJobs(customer.id);
  const historyRows = history.items.map((job) => toCustomerHistoryRow(job, timezone ?? undefined));
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div className="w-full min-w-0">
      <Group aria-label={customer.name}>
        <div className="flex items-center gap-3 px-3.5 pt-4 pb-3">
          <Avatar name={customer.name} size={44} tone="soft" />
          <div className="min-w-0">
            <h2 className="wrap-anywhere text-[16px]! font-semibold leading-[22px]">{customer.name}</h2>
            <p className="wrap-anywhere text-[13px] text-tm-os-muted">{[customer.suburb, customer.sourceLabel].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {/* Pin a desktop auto-selection before opening a draft so a resize cannot replace its customer. */}
        <div className="flex gap-2 px-3.5 pb-3.5" onClickCapture={onAction}>
          <NewJobButton customer={{ ...customer, address }} />
        </div>
        <div className="flex min-h-[34px] items-center gap-3 border-t border-tm-os-row-line px-3.5 py-[7px] text-[13px]">
          <span className="w-16 shrink-0 text-tm-os-muted">Phone</span>
          <span className="wrap-anywhere">{customer.phone}</span>
        </div>
        <div className="flex min-h-[34px] items-center gap-3 border-t border-tm-os-row-line px-3.5 py-[7px] text-[13px]">
          <span className="w-16 shrink-0 text-tm-os-muted">Email</span>
          <span className="min-w-0 wrap-anywhere">{customer.email || 'Not provided'}</span>
        </div>
        {showMoney ? (
          <div className="flex min-h-[34px] items-center gap-3 border-t border-tm-os-row-line px-3.5 py-[7px] text-[13px]">
            <span className="w-16 shrink-0 text-tm-os-muted">Owes</span>
            <span className={customer.overdueCents ? "font-medium text-tm-danger-text" : ""}>
              {customer.owedCents == null ? '—' : customer.owedCents ? formatAUD(customer.owedCents) : 'Nothing owing'}
              {customer.overdueCents ? ` · ${formatAUD(customer.overdueCents)} overdue` : ''}
            </span>
          </div>
        ) : null}
      </Group>
      <Group className="mt-3" aria-labelledby={`history-${customer.id}`}>
        <h3 id={`history-${customer.id}`} className="px-3.5 pt-3 pb-1 text-[13px]! font-semibold">History</h3>
        {history.isLoading ? <LoadingState label="Loading history" rows={2} /> : null}
        {history.error ? <ErrorState message={history.error.message} onRetry={() => history.refetch()} /> : null}
        {!history.isLoading && !history.error && !historyRows.length ? (
          <p role="status" className="px-3.5 pb-3 text-[13px] text-tm-os-muted">No past jobs yet.</p>
        ) : null}
        {historyRows.map((row) => (
          <div key={row.id} className="border-t border-tm-os-row-line px-3.5 py-2 text-[13px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 wrap-anywhere text-[14px] font-medium">{row.title}</span>
              {showMoney && row.amount ? <span className="shrink-0 tabular-nums">{row.amount}</span> : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-tm-os-muted">
              <span>{row.when}</span>
              {row.invoiceNumber ? (
                <span>· {row.invoiceNumber} {row.invoiceStatus ? `(${row.invoiceStatus})` : ''}{showMoney && row.owed && row.owed !== '$0.00' ? ` · ${row.owed} owing` : ''}</span>
              ) : null}
              {showMoney && row.invoiceId && (
                <a href={`/dashboard/payments?invoice=${encodeURIComponent(row.invoiceId)}`}
                  aria-label={`Open invoice ${row.invoiceNumber}`}
                  className="inline-flex min-h-11 items-center font-medium text-tm-cta underline underline-offset-2">
                  Open invoice
                </a>
              )}
            </div>
          </div>
        ))}
        {history.data && !!historyRows.length ? (
          <div className="px-3.5 pb-2">
            <LoadMore loaded={historyRows.length} noun="jobs" hasMore={!!history.hasNextPage}
              loading={history.isFetchingNextPage} onLoadMore={() => { void history.fetchNextPage(); }} />
          </div>
        ) : null}
      </Group>
      <Group aria-label="Note" className="mt-3">
        <div className="px-3.5 py-[7px] text-[13px]">
          <h3 className="mb-1 font-semibold">Internal note</h3>
          <p className="whitespace-pre-line wrap-anywhere text-[14px] leading-5">{customer.note || 'No note yet.'}</p>
          <Button size="sm" variant="secondary" className="mt-2 min-h-11!" onClick={() => { onAction(); setSaved(false); setEditing(true); }}>
            {customer.note ? 'Edit note' : 'Add note'}
          </Button>
          <p role="status" className="mt-2 text-tm-cta empty:hidden">{saved ? "Note saved." : ""}</p>
        </div>
      </Group>
      {editing && <NoteForm customer={customer} onCancel={() => setEditing(false)}
        onSaved={() => { setEditing(false); setSaved(true); }} />}
    </div>
  );
}

function NoteForm({ customer, onCancel, onSaved }: { customer: CustomerRow; onCancel: () => void; onSaved: () => void }) {
  const save = useSaveCustomerNotes();
  const intentKey = useIntentKey();
  return (
    <FormDialog title={`Edit note for ${customer.name}`} submitLabel="Save note" pending={save.isPending}
      onCancel={onCancel} error={save.error?.message}
      onSubmit={(data) => {
        const notes = String(data.get("notes") ?? "");
        save.mutate({ id: customer.id, notes, idempotencyKey: intentKey(notes) }, { onSuccess: onSaved });
      }}>
      <FieldLabel unstyled className="block">
        <span className="sr-only">Note for {customer.name}</span>
        <Textarea unstyled name="notes" className="w-full rounded-tm-os-control border border-tm-os-control-line p-3"
          rows={4} maxLength={5000} defaultValue={customer.note} />
      </FieldLabel>
      <p className="text-[13px] text-tm-os-muted">Internal only. The customer does not see this note.</p>
    </FormDialog>
  );
}
