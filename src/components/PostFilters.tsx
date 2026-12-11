import Link from "next/link";
import { CATEGORIES, CATEGORY_LABELS, LOCATIONS } from "@/constants";
import { primaryButtonClass } from "@/components/FormParts";

export type FeedFilters = {
  type?: string;
  category?: string;
  location?: string;
  q?: string;
  mine?: string;
  page?: string;
};

const TYPE_TABS = [
  { value: "", label: "All" },
  { value: "lost", label: "Lost" },
  { value: "found", label: "Found" },
] as const;

const activeTabClass =
  "rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-ink";

const inactiveTabClass =
  "rounded-lg border border-neutral-300 bg-surface px-3 py-1.5 text-sm hover:bg-neutral-100";

const fieldClass =
  "rounded-lg border border-neutral-300 bg-surface px-2.5 py-1.5 text-sm text-neutral-900 focus:border-brand focus:ring-2 focus:ring-brand/40";

export function hrefFor(filters: FeedFilters, overrides: FeedFilters = {}): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/posts?${query}` : "/posts";
}

export default function PostFilters({
  filters,
  mine = false,
  action = "/posts",
  customCategories = [],
  customLocations = [],
}: {
  filters: FeedFilters;
  mine?: boolean;
  action?: string;
  customCategories?: string[];
  customLocations?: string[];
}) {
  const hasFilters = Boolean(filters.type || filters.category || filters.location || filters.q);

  return (
    <div className="sticky top-16 z-30 -mx-4 border-b border-neutral-200 bg-black/70 px-4 py-3 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-2">
        {TYPE_TABS.map((tab) => {
          const active = (filters.type ?? "") === tab.value;
          return (
            <Link
              key={tab.value || "all"}
              href={hrefFor(filters, { type: tab.value, page: "" })}
              aria-current={active ? "page" : undefined}
              className={active ? activeTabClass : inactiveTabClass}
            >
              {tab.label}
            </Link>
          );
        })}
        {mine ? (
          <Link
            href={hrefFor(filters, { mine: "", page: "" })}
            aria-current="page"
            className={activeTabClass}
          >
            My posts
          </Link>
        ) : null}
        {hasFilters ? (
          <Link
            href={action}
            className="ml-auto px-2 py-1.5 text-xs text-neutral-600 underline underline-offset-2 hover:text-neutral-900"
          >
            Clear filters
          </Link>
        ) : null}
      </div>

      <form method="get" action={action} className="mt-3 flex flex-wrap items-end gap-2">
        {filters.type ? <input type="hidden" name="type" value={filters.type} /> : null}
        {mine ? <input type="hidden" name="mine" value="1" /> : null}

        <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs text-neutral-600">
          Search
          <input
            className={`${fieldClass} min-w-0`}
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="earbuds, ID card…"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          Category
          <select className={`${fieldClass} w-36`} name="category" defaultValue={filters.category ?? ""}>
            <option value="">Any</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
            {customCategories.length > 0 ? (
              <optgroup label="Other">
                {customCategories.map((custom) => (
                  <option key={custom} value={custom}>
                    {custom}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          Location
          <select className={`${fieldClass} w-44`} name="location" defaultValue={filters.location ?? ""}>
            <option value="">Anywhere</option>
            {LOCATIONS.map((location) => (
              <option key={location} value={location}>
                {location}
              </option>
            ))}
            {customLocations.length > 0 ? (
              <optgroup label="Other">
                {customLocations.map((custom) => (
                  <option key={custom} value={custom}>
                    {custom}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </label>

        <button
          type="submit"
          className={primaryButtonClass}
        >
          Apply
        </button>
      </form>
    </div>
  );
}
