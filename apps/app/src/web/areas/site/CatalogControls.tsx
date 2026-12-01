// spec/app/models.md, "Story: Filter the catalog"; spec/app/console/catalog.md, "Story: Browse the catalog"
import { Button, Select } from "@repo/ui";
import { SearchField } from "../../search.tsx";

export type CatalogFilterId = "provider" | "workload" | "sort";

type CatalogControl = {
  id: CatalogFilterId;
  label: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
};

export type CatalogControlsProps = {
  inventory: boolean;
  routedCount: number;
  inventoryCount: number;
  chooseInventory: (inventory: boolean) => void;
  query: string;
  search: (query: string) => void;
  filters: readonly CatalogControl[];
  onFilterChange: (id: CatalogFilterId, value: string) => void;
};

const target = "min-h-11 md:min-h-9 md:py-1.5 md:pointer-coarse:min-h-11";

/**
 * @design packages/design-system/design.md#layout-and-effects
 */
export function CatalogControls({ inventory, routedCount, inventoryCount, chooseInventory, query, search, filters, onFilterChange }: CatalogControlsProps) {
  const sources = [
    { label: "On Sonnely", count: routedCount, inventory: false },
    { label: "Provider inventory", count: inventoryCount, inventory: true },
  ];
  return (
    <div className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-2.5 sm:p-3" data-catalog-controls>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label="Catalog inventory">
        {sources.map((source) => (
          <Button
            key={source.label}
            type="button"
            variant={inventory === source.inventory ? "primary" : "outline"}
            size="auto"
            className={`${target} gap-1 rounded-control px-2 text-xs sm:px-2.5 sm:text-sm`}
            aria-pressed={inventory === source.inventory}
            onClick={() => chooseInventory(source.inventory)}
          >
            {source.label} <span className="tabular-nums">· {source.count}</span>
          </Button>
        ))}
      </div>
      <div className="grid min-w-0 grid-cols-2 items-end gap-2 min-[500px]:grid-cols-3 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
        <SearchField
          className="col-span-full lg:col-span-1"
          inputClassName={target}
          value={query}
          onChange={(event) => search(event.currentTarget.value)}
          placeholder="Find a model"
          aria-label="Find a model"
        />
        {filters.map(({ id, label, value, options }) => (
          <label key={id} className="grid min-w-0 gap-0.5 text-xs font-medium text-muted-foreground">
            <span>{label}</span>
            <Select className={`${target} min-w-0 ps-2`} value={value} onChange={(event) => onFilterChange(id, event.currentTarget.value)}>
              {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
          </label>
        ))}
      </div>
    </div>
  );
}
