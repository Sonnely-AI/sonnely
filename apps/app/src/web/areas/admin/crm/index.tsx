// spec/app/admin/crm.md, "Story: Keep customer relationship state"
import { Alert, Button, Card } from "@repo/ui";
import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { deleteCustomerSegment, readCustomers, readFlags, readSegments, saveCustomerSegment, setCustomerFlag } from "../api.ts";
import { useAdminRead } from "../use-admin-read.ts";
import { SearchField } from "../../../search.tsx";
import {
  BulkFlagBar,
  CustomerFilters,
  CustomersTable,
  ExportCustomers,
  SegmentChips,
  type CustomerSort,
} from "./customers.tsx";
import { CustomerWorkspace } from "./customer.tsx";
import { type CrmView, type Customer, type Segment } from "./shared.tsx";
import { SupportInbox } from "../support.tsx";
import { TracesPanel } from "../traces.tsx";
import { Skeleton } from "../ui.tsx";

export type { CrmView };

function formText(fields: FormData, name: string) {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * @model spec/app/admin/crm.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function AdminCrm({ view, canOpenCustomer = true }: { view: CrmView; canOpenCustomer?: boolean }) {
  const [search, setSearch] = useState("");
  const [flag, setFlag] = useState("");
  const [funded, setFunded] = useState("any");
  const [activeOnly, setActiveOnly] = useState(false);
  const [sort, setSort] = useState<CustomerSort>("recent");
  const [selected, setSelected] = useState<Customer["id"][]>([]);
  const [bulkFlag, setBulkFlag] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [segmentId, setSegmentId] = useState("");
  const [segmentError, setSegmentError] = useState("");
  const [trail, setTrail] = useState<string[]>([]);
  const [account, setAccount] = useState("");
  const [revision, setRevision] = useState(0);
  const cursor = trail.at(-1);
  const params = new URLSearchParams({ search, ...(cursor ? { cursor } : {}) });
  if (view === "customers") {
    if (flag) params.set("flag", flag);
    if (funded !== "any") params.set("funded", funded);
    if (activeOnly) params.set("active", "true");
    if (sort !== "recent") params.set("sort", sort);
  }
  const state = useAdminRead(view === "customers" ? readCustomers : undefined, params.toString(), revision);
  const segments = useAdminRead(view === "customers" ? readSegments : undefined, undefined, revision);
  const flagOptions = useAdminRead(view === "customers" ? readFlags : undefined, undefined, revision);
  const refresh = () => setRevision((value) => value + 1);
  function applySegment(segment: Segment) {
    try {
      const saved = JSON.parse(segment.definition) as {
        search?: string;
        flag?: string;
        funded?: string;
        active?: boolean;
      };
      setSearch(typeof saved.search === "string" ? saved.search : "");
      setFlag(typeof saved.flag === "string" ? saved.flag : "");
      setFunded(saved.funded === "funded" || saved.funded === "unfunded" ? saved.funded : "any");
      setActiveOnly(Boolean(saved.active));
      setTrail([]);
      setSegmentId(segment.id);
      setSegmentError("");
    } catch {
      setSegmentError("That saved view could not be read.");
    }
  }

  async function saveView(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = formText(new FormData(form), "view-name").trim();
    if (!name) return;
    setSegmentError("");
    try {
      const saved = await saveCustomerSegment({
        name,
        definition: JSON.stringify({ search, flag, funded, active: activeOnly }),
      });
      form.reset();
      setSegmentId(saved.id);
      refresh();
    } catch (error) {
      setSegmentError(error instanceof Error ? error.message : "Could not save the view.");
    }
  }

  async function deleteView() {
    if (!segmentId) return;
    setSegmentError("");
    try {
      await deleteCustomerSegment(segmentId);
      setSegmentId("");
      refresh();
    } catch (error) {
      setSegmentError(error instanceof Error ? error.message : "Could not delete the view.");
    }
  }

  async function flagSelected(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = bulkFlag.trim();
    if (!value || !selected.length) return;
    setBulkBusy(true);
    setBulkError("");
    try {
      for (const accountId of selected) await setCustomerFlag({ account: accountId, flag: value, set: true });
      setSelected([]);
      setBulkFlag("");
      refresh();
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : "Could not flag the selected accounts.");
    } finally {
      setBulkBusy(false);
    }
  }

  if (account) return <CustomerWorkspace id={account} back={() => setAccount("")} open={setAccount} />;
  if (view === "support") return <SupportInbox open={canOpenCustomer ? setAccount : undefined} />;

  const title = { customers: "Customers", support: "Support inbox", traces: "Request traces" };
  return (
    <Card asChild>
      <section aria-labelledby="crm-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="crm-heading">{title[view]}</h2>
          </div>
          {view === "customers" && (
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Refresh {view}
            </Button>
          )}
        </div>
        {view === "customers" && (
          <div data-crm-directory="controls">
            <form
              data-crm-directory="search"
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(formText(new FormData(event.currentTarget), "search").trim());
                setTrail([]);
              }}
            >
              <SearchField
                name="search"
                maxLength={80}
                aria-label="Search customers"
                placeholder="@username or wallet address"
              />
              <Button type="submit" variant="outline">
                <Search size={16} aria-hidden="true" /> Search
              </Button>
            </form>
            <CustomerFilters
              flag={flag}
              setFlag={setFlag}
              funded={funded}
              setFunded={setFunded}
              activeOnly={activeOnly}
              setActiveOnly={setActiveOnly}
              sort={sort}
              setSort={setSort}
              segmentId={segmentId}
              setSegmentId={setSegmentId}
              segments={segments}
              flagOptions={flagOptions}
              applySegment={applySegment}
              deleteView={deleteView}
              saveView={saveView}
              segmentError={segmentError}
              setTrail={setTrail}
            />
            <ExportCustomers rows={state?.data?.page ?? []} />
          </div>
        )}
        {view === "customers" && (
          <SegmentChips
            segments={segments}
            segmentId={segmentId}
            setSegmentId={setSegmentId}
            applySegment={applySegment}
          />
        )}
        {view === "customers" && selected.length > 0 && (
          <BulkFlagBar
            selected={selected}
            setSelected={setSelected}
            bulkFlag={bulkFlag}
            setBulkFlag={setBulkFlag}
            flagOptions={flagOptions}
            bulkBusy={bulkBusy}
            bulkError={bulkError}
            flagSelected={flagSelected}
          />
        )}
        {view === "traces" ? (
          <TracesPanel open={setAccount} />
        ) : state?.error ? (
          <Alert variant="destructive">{state.error}</Alert>
        ) : !state?.data ? (
          <Skeleton rows={6} />
        ) : (
          <>
            {view === "customers" && (
              <CustomersTable
                rows={state.data.page}
                selected={selected}
                setSelected={setSelected}
                open={setAccount}
              />
            )}
            {(trail.length > 0 || !state.data.isDone) && (
              <div data-site-actions="">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!trail.length}
                  onClick={() => setTrail(trail.slice(0, -1))}
                >
                  Previous page
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={state.data.isDone}
                  onClick={() => {
                    if (state.data) setTrail([...trail, state.data.continueCursor]);
                  }}
                >
                  Next page
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </Card>
  );
}
