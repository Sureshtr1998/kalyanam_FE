import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Repeat, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ErrorNote, Panel } from "./shared";
import { DOT, DOT_LABEL, useOps, type ModuleId } from "./opsUtils";
import { PreviewDialog, Row, type CalendarPost, type PreviewAction } from "./ItemPreview";

interface CalendarData {
  actions: PreviewAction[];
  posts: CalendarPost[];
  recurring: { at: string; module: ModuleId; title: string }[];
  /** Hindu calendar entries the agent plans around (computed from the panchang). */
  festivals?: Festival[];
}

interface Festival {
  key: string;
  name: string;
  start: string;
  end: string;
  kind: "festival" | "auspicious" | "no_weddings";
  regions: string[];
  note: string;
}

const KIND_LABEL: Record<Festival["kind"], string> = { festival: "Festival", auspicious: "Auspicious", no_weddings: "No weddings" };
const KIND_STYLE: Record<Festival["kind"], string> = {
  festival: "border-gold/50 bg-gold/10",
  auspicious: "border-success/40 bg-success/10",
  no_weddings: "border-border bg-muted",
};

const istDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Month grid with coloured dots (tap a day) and the chosen day as a short
 * list: coming up, then done, cancelled folded away. Tapping an item shows
 * what goes out: the post or ad as it will look, the blog link, the reply.
 */
export const CalendarView = () => {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => istDay(new Date().toISOString()));
  const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - 7).toISOString();
  const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 7).toISOString();
  const { data, error, reload } = useOps<CalendarData>(`/manage/ops/calendar?from=${from}&to=${to}`);
  const [open, setOpen] = useState<{ kind: "post"; post: CalendarPost } | { kind: "action"; action: PreviewAction } | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, { modules: Set<ModuleId>; count: number }>();
    const add = (iso: string, mod: ModuleId) => {
      if (!DOT[mod]) return;
      const k = istDay(iso);
      const row = m.get(k) ?? { modules: new Set(), count: 0 };
      row.modules.add(mod);
      row.count++;
      m.set(k, row);
    };
    data?.actions.filter((a) => a.runAt && a.status !== "cancelled").forEach((a) => add(a.runAt!, a.module));
    data?.posts.filter((p) => p.status !== "cancelled").forEach((p) => add(p.publishAt, "organic"));
    data?.recurring.forEach((r) => add(r.at, r.module));
    return m;
  }, [data]);

  const cells = useMemo(() => {
    const first = new Date(cursor);
    const lead = (first.getDay() + 6) % 7; // Monday first
    return Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - lead + i));
  }, [cursor]);

  // One list for the day: coming up first (soonest first), then done; cancelled folded away at the bottom.
  type Entry = { key: string; at: string; module: ModuleId; title: string; status: string; open: () => void };
  const entries: Entry[] = [
    ...(data?.posts ?? [])
      .filter((p) => istDay(p.publishAt) === selected)
      .map((p) => ({ key: p._id, at: p.publishAt, module: "organic" as ModuleId, title: `${p.language} post: ${p.topic}`, status: p.status, open: () => setOpen({ kind: "post", post: p }) })),
    ...(data?.actions ?? [])
      .filter((a) => a.runAt && istDay(a.runAt) === selected)
      .map((a) => ({ key: a._id, at: a.runAt!, module: a.module, title: a.title, status: a.status, open: () => setOpen({ kind: "action", action: a }) })),
  ];
  const upcoming = (e: Entry) => ["scheduled", "running", "shadow", "needs_you", "design"].includes(e.status);
  const byTime = (x: Entry, y: Entry) => Date.parse(x.at) - Date.parse(y.at);
  const coming = entries.filter((e) => upcoming(e)).sort(byTime);
  const past = entries.filter((e) => !upcoming(e) && e.status !== "cancelled").sort(byTime);
  const cancelled = entries.filter((e) => e.status === "cancelled").sort(byTime);
  const dayRecurring = (data?.recurring ?? []).filter((r) => istDay(r.at) === selected);
  const dayFestivals = (data?.festivals ?? []).filter((f) => f.start <= selected && f.end >= selected);
  // Single-day festivals get a star on their day.
  const festivalDays = useMemo(() => new Set((data?.festivals ?? []).filter((f) => f.kind !== "no_weddings" && f.start === f.end).map((f) => f.start)), [data]);
  const today = istDay(new Date().toISOString());

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
      {/* On a laptop the month stays put while the day's list scrolls. */}
      <Panel
        className="lg:sticky lg:top-20 lg:self-start"
        title={cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
        actions={
          <>
            <Button size="icon-sm" variant="outline" aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}><ChevronLeft /></Button>
            <Button size="icon-sm" variant="outline" aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}><ChevronRight /></Button>
          </>
        }
      >
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const k = d.toLocaleDateString("en-CA");
            const info = byDay.get(k);
            const inMonth = d.getMonth() === cursor.getMonth();
            return (
              <button
                key={k}
                onClick={() => setSelected(k)}
                className={cn(
                  "flex aspect-square flex-col items-center justify-center gap-1 rounded-xl text-sm transition-colors",
                  !inMonth && "text-muted-foreground/50",
                  k === selected ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                  k === today && k !== selected && "ring-2 ring-gold"
                )}
              >
                <span className="flex items-center gap-0.5">
                  {d.getDate()}
                  {festivalDays.has(k) && <Sparkles aria-label="Festival" className={cn("size-2.5", k === selected ? "text-primary-foreground" : "text-gold")} />}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {[...(info?.modules ?? [])].slice(0, 4).map((m) => <i key={m} className={cn("size-1.5 rounded-full", k === selected ? "bg-primary-foreground" : DOT[m])} />)}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {(Object.keys(DOT) as ModuleId[]).map((m) => <span key={m} className="flex items-center gap-1"><i className={cn("size-2 rounded-full", DOT[m])} />{DOT_LABEL[m]}</span>)}
          <span className="flex items-center gap-1"><Sparkles className="size-2.5 text-gold" />Festival</span>
        </div>
      </Panel>

      <div className="space-y-3">
        <h3 className="font-display text-xl font-bold">
          {new Date(`${selected}T12:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        </h3>
        {dayFestivals.map((f) => (
          <div key={f.key} className={cn("rounded-2xl border px-4 py-3 text-sm", KIND_STYLE[f.kind])}>
            <p className="flex flex-wrap items-center gap-x-2 font-medium">
              {f.name}
              <span className="text-xs font-normal text-muted-foreground">
                {KIND_LABEL[f.kind]} · {f.regions.length >= 4 ? "all languages" : f.regions.join(", ")}
                {f.start !== f.end && ` · ${new Date(`${f.start}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${new Date(`${f.end}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
              </span>
            </p>
            {f.note && <p className="mt-0.5 text-xs text-muted-foreground">{f.note}</p>}
          </div>
        ))}
        {coming.map((e) => (
          <Row key={e.key} at={e.at} module={e.module} title={e.title} status={e.status} onOpen={e.open} />
        ))}
        {dayRecurring.map((r) => (
          <div key={r.title} className="flex items-center gap-3 rounded-xl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
            <Repeat className="size-3.5 shrink-0" />
            <span className="w-16 shrink-0 text-xs">{time(r.at)}</span>
            <span className="min-w-0 flex-1 truncate">{r.title}</span>
          </div>
        ))}
        {past.map((e) => (
          <Row key={e.key} at={e.at} module={e.module} title={e.title} status={e.status} onOpen={e.open} />
        ))}
        {!coming.length && !past.length && !dayRecurring.length && !dayFestivals.length && (
          <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Nothing done or planned on this day.</p>
        )}
        {cancelled.length > 0 && (
          <details className="rounded-2xl border border-dashed border-border px-4 py-3">
            <summary className="cursor-pointer text-sm text-muted-foreground">Cancelled ({cancelled.length})</summary>
            <div className="mt-3 space-y-2 opacity-80">
              {cancelled.map((e) => (
                <Row key={e.key} at={e.at} module={e.module} title={e.title} status={e.status} onOpen={e.open} />
              ))}
            </div>
          </details>
        )}
        <PreviewDialog item={open} onClose={() => setOpen(null)} onChanged={reload} />
      </div>
    </div>
  );
};
