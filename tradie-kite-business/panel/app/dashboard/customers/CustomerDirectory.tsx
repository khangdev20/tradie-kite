"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { z } from "zod";
import { useSearchParams } from "next/navigation";
import { useCustomers, useCustomer, useCustomerJobs, useSaveCustomerNotes } from "../../../lib/queries/facade";
import { toCustomerRow, toCustomerHistoryRow, type CustomerRow } from "../../../lib/adapters/customers";
import { useDebouncedSearch } from "../../../lib/use-debounced-search";
import { DataRow, DataTable, type DataColumn } from "../../../components/data-table";
import { SearchField, TextareaField } from "../../../components/form-controls";
import { FormDialog, useIntentKey } from "../../../components/form-dialog";
import { LoadMore } from "../../../components/load-more";
import { JobScheduleLink } from "../../../components/job-schedule-link";
import { NewJobButton } from "../../../components/new-job";
import { PanelPage } from "../../../components/panel-page";
import { SegmentedControl } from "../../../components/segmented-control";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Separator } from "../../../components/ui/separator";
import { formatAUD } from "../../../lib/format";
import { useMediaQuery } from "../../../lib/use-media-query";
import { usePanelSession } from "../../panel-session";
import { CustomerImport } from './CustomerImport';
import { NewCustomer } from "./NewCustomer";

const filters = {
  All: () => true,
  "From website": (c: CustomerRow) => c.source === "WEBSITE",
  Repeat: (c: CustomerRow) => c.jobs >= 3,
};
type Filter = keyof typeof filters;

const spentColumn: DataColumn = { header: "Spent", numeric: true, width: "98px" };
const owingColumn: DataColumn = { header: "Owing", numeric: true, width: "98px" };
const baseColumns: DataColumn[] = [
  { header: "Customer" },
  { header: "Source", width: "96px" },
  { header: "Jobs", numeric: true, width: "64px" },
  { header: "Last job", width: "88px" },
];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? "").join("") || "?";
}

export function CustomerDirectory() {
  const customer = useSearchParams().get("customer");
  return <Directory key={customer === null ? "list" : "linked-" + customer} linkedCustomer={customer} />;
}

function Directory({ linkedCustomer }: { linkedCustomer: string | null }) {
  const showMoney = usePanelSession().role === "owner";
  const stacked = useMediaQuery("(width < 80rem)");
  const compact = useMediaQuery("(width < 64rem)");
  const list = useRef<HTMLDivElement>(null);
  const previousRow = useRef<HTMLElement | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [owingOnly, setOwingOnly] = useState(false);
  const { query, setQuery, search, searching } = useDebouncedSearch();
  const customers = useCustomers(owingOnly && showMoney, search);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const details = useRef<HTMLDivElement>(null);
  const focusDetail = useRef(linkedCustomer !== null);
  const columns = showMoney
    ? [...baseColumns.slice(0, 3), owingColumn, spentColumn, baseColumns[3]!]
    : baseColumns;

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
    ? toCustomerRow(detail.data, detail.data)
    : undefined;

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
    <PanelPage
      title="Customers"
      actions={
        !detailOnly && (
          <div className="flex flex-wrap gap-2">
            <CustomerImport />
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Add customer
            </Button>
          </div>
        )
      }
    >
      {creating && (
        <NewCustomer
          onClose={() => setCreating(false)}
          onCreated={(id, existing) => {
            setCreating(false);
            setQuery("");
            setFilter("All");
            setOwingOnly(false);
            selectCustomer(id);
            setNotice(existing ? "Existing customer selected." : "Customer added.");
          }}
        />
      )}
      <p role="status" className="text-sm font-medium text-emerald-800 empty:hidden">{notice}</p>

      <div className="flex flex-col items-start gap-6 xl:flex-row">
        <div hidden={detailOnly} ref={list} tabIndex={-1} className="w-full min-w-0 flex-1 space-y-4 outline-none">
          <h2 className="sr-only">Customer directory</h2>
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              wrapperClassName="w-full sm:w-64"
              maxLength={200}
              label="Search customers"
              placeholder="Name, suburb or phone"
              value={query}
              onChange={(event) => { clearSelection(); setQuery(event.target.value); }}
            />
            <SegmentedControl
              label="Customer filters"
              options={(Object.keys(filters) as Filter[]).map((label) => ({ value: label, label }))}
              value={filter}
              onChange={(value) => { clearSelection(); setFilter(value); }}
            />
            {showMoney && (
              <Button
                type="button"
                size="sm"
                variant={owingOnly ? "default" : "outline"}
                aria-pressed={owingOnly}
                data-on={owingOnly || undefined}
                onClick={() => { clearSelection(); setOwingOnly((v) => !v); }}
              >
                Owing
              </Button>
            )}
          </div>

          {filter !== "All" && customers.hasNextPage && !!visible.length && (
            <p className="text-xs text-muted-foreground">
              “{filter}” applies to loaded customers. Load more to see other matches.
            </p>
          )}

          {(searching || customers.isLoading) && <LoadingState label="Loading customers" />}
          {!searching && customers.error && (
            <ErrorState message={customers.error.message} onRetry={() => customers.refetch()} />
          )}

          {!!visible.length && (
            compact ? (
              <Card className="overflow-hidden py-0">
                <ul aria-label="Customers" className="divide-y">
                  {visible.map((customer) => (
                    <li key={customer.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        onClick={() => selectCustomer(customer.id)}
                      >
                        <Avatar className="size-10 shrink-0">
                          <AvatarFallback className="text-xs font-medium">{initials(customer.name)}</AvatarFallback>
                        </Avatar>
                        <span className="grid min-w-0 flex-1 gap-0.5 break-words text-xs text-muted-foreground">
                          <span className="text-sm font-semibold text-foreground">{customer.name}</span>
                          <span>{[customer.suburb, customer.phone].filter(Boolean).join(" · ")}</span>
                          <span>
                            {customer.jobs} {customer.jobs === 1 ? "job" : "jobs"}
                            {showMoney && !!customer.owedCents && (
                              <span className={customer.overdueCents ? "font-medium text-destructive" : ""}>
                                {" "}· {formatAUD(customer.owedCents)} owing
                              </span>
                            )}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <div className="overflow-x-auto rounded-lg border bg-card">
                <DataTable columns={columns} label="Customers">
                  {visible.map((customer) => (
                    <DataRow
                      key={customer.id}
                      columns={columns}
                      selected={selectedId === customer.id}
                      onSelect={() => selectCustomer(customer.id)}
                      cells={[
                        <span className="flex min-w-0 items-center gap-2.5" key={customer.id}>
                          <Avatar className="size-8 shrink-0">
                            <AvatarFallback className="text-xs font-medium">{initials(customer.name)}</AvatarFallback>
                          </Avatar>
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-medium text-foreground">{customer.name}</span>
                            <span className="block break-words text-xs text-muted-foreground">{customer.suburb || customer.phone}</span>
                          </span>
                        </span>,
                        <span className="text-muted-foreground" key="source">{customer.sourceLabel}</span>,
                        customer.jobs,
                        ...(showMoney ? [
                          <span key="owing" className={customer.overdueCents ? "font-medium text-destructive" : "text-muted-foreground"}>
                            {customer.owedCents ? formatAUD(customer.owedCents) : "–"}
                          </span>,
                          customer.spent != null ? formatAUD(Math.round(customer.spent * 100)) : "–",
                        ] : []),
                        <span className="text-muted-foreground" key="last">{customer.last}</span>,
                      ]}
                    />
                  ))}
                </DataTable>
              </div>
            )
          )}

          {showEmpty && (
            filtered ? (
              <EmptyState
                title={customers.hasNextPage ? "No matches in the customers loaded so far" : "No customers match"}
                message={customers.hasNextPage ? "Load more customers to check the next page." : "Try another name, suburb or phone number."}
                action={<Button type="button" variant="outline" onClick={clearFilters}>Clear filters</Button>}
              />
            ) : (
              <EmptyState
                title="No customers yet"
                message="Select Add customer to save a name and phone number. You can then book a job from their profile."
              />
            )
          )}

          {customers.data && !searching && (visible.length > 0 || customers.hasNextPage) && (
            <LoadMore
              loaded={visible.length}
              noun="customers"
              hasMore={!!customers.hasNextPage}
              loading={customers.isFetchingNextPage}
              onLoadMore={() => { void customers.fetchNextPage(); }}
            />
          )}
        </div>

        {selectedId !== undefined && (
          <aside aria-label="Customer details" className="w-full shrink-0 xl:w-96">
            <div ref={details} tabIndex={-1} className="space-y-4 outline-none">
              {detailOnly && (
                <Button type="button" variant="outline" onClick={backToList}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Back to customers
                </Button>
              )}
              {detail.isLoading && <LoadingState label="Loading customer" />}
              {(invalidId || mismatched || detail.error) && (
                <ErrorState
                  message="Couldn’t open this customer. Check the link or choose a customer from the list."
                  onRetry={invalidId ? undefined : () => detail.refetch()}
                />
              )}
              {selectedRow && (
                <CustomerDetails
                  key={selectedRow.id}
                  customer={selectedRow}
                  address={detail.data?.address}
                  showMoney={showMoney}
                  onAction={() => setSelection(selectedRow.id)}
                />
              )}
            </div>
          </aside>
        )}
      </div>
    </PanelPage>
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
    <div className="w-full min-w-0 space-y-4">
      <Card aria-label={customer.name}>
        <CardHeader className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar className="size-11 shrink-0">
              <AvatarFallback className="text-sm font-semibold">{initials(customer.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h2 className="break-words text-base font-semibold leading-tight text-foreground">{customer.name}</h2>
              <p className="break-words text-xs text-muted-foreground">
                {[customer.suburb, customer.sourceLabel].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex gap-2" onClickCapture={onAction}>
            <NewJobButton customer={{ ...customer, address }} />
          </div>
        </CardHeader>
        <Separator />
        <CardContent className="divide-y px-6 py-0 text-sm">
          <div className="flex items-center gap-3 py-3">
            <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">Phone</span>
            <span className="break-words text-foreground">{customer.phone}</span>
          </div>
          <div className="flex items-center gap-3 py-3">
            <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">Email</span>
            <span className="min-w-0 break-words text-foreground">{customer.email || "Not provided"}</span>
          </div>
          {showMoney && (
            <div className="flex items-center gap-3 py-3">
              <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">Owes</span>
              <span className={customer.overdueCents ? "font-medium text-destructive" : "text-foreground"}>
                {customer.owedCents == null ? "—" : customer.owedCents ? formatAUD(customer.owedCents) : "Nothing owing"}
                {customer.overdueCents ? ` · ${formatAUD(customer.overdueCents)} overdue` : ""}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      <Card aria-labelledby={`history-${customer.id}`}>
        <CardHeader className="pb-3">
          <CardTitle>
            <h3 id={`history-${customer.id}`} className="text-sm font-semibold">History</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {history.isLoading && <LoadingState label="Loading history" rows={2} />}
          {history.error && <ErrorState message={history.error.message} onRetry={() => history.refetch()} />}
          {!history.isLoading && !history.error && !historyRows.length && (
            <p role="status" className="text-sm text-muted-foreground">No past jobs yet.</p>
          )}
          {historyRows.length > 0 && (
            <div className="divide-y border-t">
              {historyRows.map((row) => (
                <div key={row.id} className="py-3 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 break-words font-medium text-foreground">{row.title}</span>
                    {showMoney && row.amount && <span className="shrink-0 tabular-nums font-medium">{row.amount}</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    {row.status === "UPCOMING" ? (
                      <JobScheduleLink id={row.id} scheduledAt={row.scheduledAt} />
                    ) : <span>{row.when}</span>}
                    {row.invoiceNumber && (
                      <span>
                        · {row.invoiceNumber} {row.invoiceStatus ? `(${row.invoiceStatus})` : ""}
                        {showMoney && row.owed && row.owed !== "$0.00" ? ` · ${row.owed} owing` : ""}
                      </span>
                    )}
                    {showMoney && row.invoiceId && (
                      <a
                        href={`/dashboard/payments?invoice=${encodeURIComponent(row.invoiceId)}`}
                        aria-label={`Open invoice ${row.invoiceNumber}`}
                        className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
                      >
                        Open invoice
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {history.data && !!historyRows.length && (
            <LoadMore
              loaded={historyRows.length}
              noun="jobs"
              hasMore={!!history.hasNextPage}
              loading={history.isFetchingNextPage}
              onLoadMore={() => { void history.fetchNextPage(); }}
            />
          )}
        </CardContent>
      </Card>

      <Card aria-label="Note">
        <CardHeader className="pb-2">
          <CardTitle>
            <h3 className="text-sm font-semibold">Internal note</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="whitespace-pre-line break-words text-sm text-foreground">
            {customer.note || "No note yet."}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => { onAction(); setSaved(false); setEditing(true); }}
          >
            {customer.note ? "Edit note" : "Add note"}
          </Button>
          <p role="status" className="text-xs font-medium text-emerald-800 empty:hidden">
            {saved ? "Note saved." : ""}
          </p>
        </CardContent>
      </Card>

      {editing && (
        <NoteForm
          customer={customer}
          onCancel={() => setEditing(false)}
          onSaved={() => { setEditing(false); setSaved(true); }}
        />
      )}
    </div>
  );
}

function NoteForm({ customer, onCancel, onSaved }: { customer: CustomerRow; onCancel: () => void; onSaved: () => void }) {
  const save = useSaveCustomerNotes();
  const intentKey = useIntentKey();
  return (
    <FormDialog
      title={`Edit note for ${customer.name}`}
      submitLabel="Save note"
      pending={save.isPending}
      onCancel={onCancel}
      error={save.error?.message}
      onSubmit={(data) => {
        const notes = String(data.get("notes") ?? "");
        save.mutate({ id: customer.id, notes, idempotencyKey: intentKey(notes) }, { onSuccess: onSaved });
      }}
    >
      <TextareaField
        label={`Note for ${customer.name}`}
        hint="Internal only. The customer does not see this note."
        name="notes"
        rows={4}
        maxLength={5000}
        defaultValue={customer.note}
      />
    </FormDialog>
  );
}
