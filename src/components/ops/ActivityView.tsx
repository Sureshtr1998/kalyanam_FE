import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { ErrorNote, Panel } from "./shared";
import { MODULE_LABEL, type ActionStatus, type ModuleId } from "./opsUtils";
import { PreviewDialog, Row, type PreviewAction } from "./ItemPreview";

interface ActivityPage {
  items: PreviewAction[];
  total: number;
  page: number;
  pages: number;
}

interface Filters {
  module: ModuleId | "";
  from: string;
  to: string;
  q: string;
}

/** History in the order that helps decide what to look at: coming up, done, alerts, then cancelled (folded). */
const SECTIONS: { id: string; title: string; sub: string; statuses: ActionStatus[]; sort?: "next"; folded?: boolean }[] = [
  { id: "next", title: "Coming up", sub: "What the agent will do next, soonest first.", statuses: ["scheduled", "running", "shadow"], sort: "next" },
  { id: "done", title: "Done", sub: "Newest first.", statuses: ["done"] },
  { id: "other", title: "Needs you, failures and alerts", sub: "Newest first.", statuses: ["needs_you", "failed", "info", "idea"] },
  { id: "cancelled", title: "Cancelled", sub: "Cancelled or undone, newest first.", statuses: ["cancelled"], folded: true },
];

const selectCls = "h-9 rounded-md border border-input bg-card px-2 text-sm";

/** One section: its own list, count and "Load more". A folded section shows its count and lists only when opened. */
const Section = ({ section, filters }: { section: (typeof SECTIONS)[number]; filters: Filters }) => {
  const [open, setOpen] = useState(!section.folded);
  const [data, setData] = useState<ActivityPage | null>(null);
  const [items, setItems] = useState<PreviewAction[]>([]);
  const [preview, setPreview] = useState<PreviewAction | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (page = 1) => {
      setLoading(true);
      setError(null);
      const params: Record<string, string | number> = { page, limit: 20, status: section.statuses.join(",") };
      if (section.sort) params.sort = section.sort;
      if (filters.module) params.module = filters.module;
      if (filters.from) params.from = filters.from;
      if (filters.to) params.to = filters.to;
      if (filters.q) params.q = filters.q;
      api
        .get<ActivityPage>("/manage/ops/activity", { params })
        .then((r) => {
          setData(r.data);
          setItems((prev) => (page === 1 ? r.data.items : [...prev, ...r.data.items]));
        })
        .catch((e) => setError(errorMessage(e)))
        .finally(() => setLoading(false));
    },
    [section, filters]
  );

  useEffect(() => load(1), [load]);

  const body = (
    <div className="space-y-2">
      {error && <ErrorNote>{error}</ErrorNote>}
      {!loading && data && !items.length && <p className="px-1 text-sm text-muted-foreground">Nothing here.</p>}
      {items.map((a) => (
        <Row
          key={a._id}
          showDate
          at={section.sort === "next" ? a.runAt ?? a.createdAt : a.ranAt ?? a.runAt ?? a.createdAt}
          module={a.module}
          title={a.title}
          status={a.status}
          onOpen={() => setPreview(a)}
        />
      ))}
      <PreviewDialog item={preview ? { kind: "action", action: preview } : null} onClose={() => setPreview(null)} onChanged={() => load(1)} />
      {data && data.page < data.pages && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" disabled={loading} onClick={() => load(data.page + 1)}>
            {loading ? <Loader2 className="animate-spin" /> : null} Load more ({data.total - items.length} more)
          </Button>
        </div>
      )}
      {loading && !items.length && <p className="text-center text-sm text-muted-foreground">Loading…</p>}
    </div>
  );

  const heading = (
    <span>
      <span className="font-display text-lg font-bold">{section.title}</span>
      <span className="ml-2 text-sm text-muted-foreground">{data ? data.total : "…"}</span>
      <span className="block text-xs font-normal text-muted-foreground">{section.sub}</span>
    </span>
  );

  if (section.folded) {
    return (
      <details className="rounded-2xl border border-dashed border-border p-4" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer">{heading}</summary>
        {open && <div className="mt-3">{body}</div>}
      </details>
    );
  }
  return (
    <section className="space-y-3">
      <h3>{heading}</h3>
      {body}
    </section>
  );
};

/**
 * Everything the agent did or will do, in sections: Coming up (soonest
 * first), Done, Needs you / failures / alerts, and Cancelled (folded, last).
 * One search and filter set applies to all of them.
 */
export const ActivityView = () => {
  const [module, setModule] = useState<ModuleId | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");

  // Search waits for a pause in typing.
  useEffect(() => {
    const id = window.setTimeout(() => setQ(text.trim()), 350);
    return () => window.clearTimeout(id);
  }, [text]);

  // One stable object per filter change, so each section reloads once (not on every render).
  const filters = useMemo<Filters>(() => ({ module, from, to, q }), [module, from, to, q]);
  const filtered = !!(module || from || to || q);
  const clear = () => {
    setModule("");
    setFrom("");
    setTo("");
    setText("");
  };

  return (
    <div className="space-y-5">
      <Panel title="History" sub="What's coming up first, then what's done; cancelled things are folded away at the end.">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search names, emails, member IDs, topics…" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select className={selectCls} value={module} onChange={(e) => setModule(e.target.value as ModuleId | "")} aria-label="Area">
            <option value="">All areas</option>
            {(Object.keys(MODULE_LABEL) as ModuleId[]).filter((m) => m !== "dev").map((m) => (
              <option key={m} value={m}>
                {MODULE_LABEL[m]}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            From <input type="date" className={selectCls} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            To <input type="date" className={selectCls} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {filtered && (
            <Button size="sm" variant="ghost" onClick={clear}>
              <X /> Clear
            </Button>
          )}
        </div>
      </Panel>

      {SECTIONS.map((s) => (
        <Section key={s.id} section={s} filters={filters} />
      ))}
    </div>
  );
};
