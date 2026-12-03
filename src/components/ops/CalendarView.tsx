import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Repeat,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api from "@/utils/api";
import { cn } from "@/lib/utils";
import { ErrorNote, Panel } from "./shared";
import { DOT, DOT_LABEL, useOps, type ModuleId } from "./opsUtils";
import {
  PreviewDialog,
  Row,
  type CalendarPost,
  type PreviewAction,
} from "./ItemPreview";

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

const KIND_LABEL: Record<Festival["kind"], string> = {
  festival: "Festival",
  auspicious: "Auspicious",
  no_weddings: "No weddings",
};
const KIND_STYLE: Record<Festival["kind"], string> = {
  festival: "border-gold/50 bg-gold/10",
  auspicious: "border-success/40 bg-success/10",
  no_weddings: "border-border bg-muted",
};

const istDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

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
  const [selected, setSelected] = useState(() =>
    istDay(new Date().toISOString()),
  );
  const from = new Date(
    cursor.getFullYear(),
    cursor.getMonth(),
    1 - 7,
  ).toISOString();
  const to = new Date(
    cursor.getFullYear(),
    cursor.getMonth() + 1,
    7,
  ).toISOString();
  const { data, error, reload } = useOps<CalendarData>(
    `/manage/ops/calendar?from=${from}&to=${to}`,
  );
  const [open, setOpen] = useState<
    | { kind: "post"; post: CalendarPost }
    | { kind: "action"; action: PreviewAction }
    | null
  >(null);
  // Search across every day (names, emails, member IDs, topics); History was folded into this (29 Nov 2026).
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PreviewAction[] | null>(null);
  // Bumped after an edit or cancel in a search result, so the list refreshes.
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setQ(text.trim()), 350);
    return () => window.clearTimeout(id);
  }, [text]);
  useEffect(() => {
    if (!q) {
      setResults(null);
      return;
    }
    let live = true;
    api
      .get<{ items: PreviewAction[] }>("/manage/ops/activity", {
        params: { q, limit: 50 },
      })
      .then((r) => live && setResults(r.data.items))
      .catch(() => live && setResults([]));
    return () => {
      live = false;
    };
  }, [q, refresh]);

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
    data?.actions
      .filter((a) => a.runAt && a.status !== "cancelled")
      .forEach((a) => add(a.runAt!, a.module));
    data?.posts
      .filter((p) => p.status !== "cancelled")
      .forEach((p) => add(p.publishAt, "organic"));
    data?.recurring.forEach((r) => add(r.at, r.module));
    return m;
  }, [data]);

  const cells = useMemo(() => {
    const first = new Date(cursor);
    const lead = (first.getDay() + 6) % 7; // Monday first
    return Array.from(
      { length: 42 },
      (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - lead + i),
    );
  }, [cursor]);

  // One list for the day: coming up first (soonest first), then done; cancelled folded away at the bottom.
  type Entry = {
    key: string;
    at: string;
    module: ModuleId;
    title: string;
    status: string;
    open: () => void;
  };
  // A post and the agent's steps for it (schedule, Instagram, story) are one row: the post's, which
  // shows the picture (3 Dec 2026: the step's row opened without an image). Its status is the step's
  // while one is pending, so a drawn post waiting for its time reads "Scheduled".
  const postIds = new Set((data?.posts ?? []).map((p) => p._id));
  const isPostStep = (a: PreviewAction) => (a.ref?.kind === "post" || a.ref?.kind === "post-ig") && !!a.ref.id && postIds.has(a.ref.id);
  const pendingStep = new Map(
    (data?.actions ?? [])
      .filter((a) => isPostStep(a) && ["scheduled", "running", "needs_you", "shadow"].includes(a.status))
      .map((a) => [a.ref!.id!, a.status]),
  );
  const entries: Entry[] = [
    ...(data?.posts ?? [])
      .filter((p) => istDay(p.publishAt) === selected)
      .map((p) => ({
        key: p._id,
        at: p.publishAt,
        module: "organic" as ModuleId,
        title: `${p.language} ${p.kind === "story" ? "story" : p.kind === "safety" ? "safety post" : "post"}: ${p.topic}`,
        status: p.status === "cancelled" || p.status === "published" ? p.status : pendingStep.get(p._id) ?? p.status,
        open: () => setOpen({ kind: "post", post: p }),
      })),
    ...(data?.actions ?? [])
      .filter((a) => a.runAt && istDay(a.runAt) === selected && !isPostStep(a))
      .map((a) => ({
        key: a._id,
        at: a.runAt!,
        module: a.module,
        title: a.title,
        status: a.status,
        open: () => setOpen({ kind: "action", action: a }),
      })),
  ];
  const upcoming = (e: Entry) =>
    ["scheduled", "running", "shadow", "needs_you", "design", "planned"].includes(
      e.status,
    );
  const byTime = (x: Entry, y: Entry) => Date.parse(x.at) - Date.parse(y.at);
  const coming = entries.filter((e) => upcoming(e)).sort(byTime);
  const past = entries
    .filter((e) => !upcoming(e) && e.status !== "cancelled")
    .sort(byTime);
  const cancelled = entries
    .filter((e) => e.status === "cancelled")
    .sort(byTime);
  const dayRecurring = (data?.recurring ?? []).filter(
    (r) => istDay(r.at) === selected,
  );
  const dayFestivals = (data?.festivals ?? []).filter(
    (f) => f.start <= selected && f.end >= selected,
  );
  // Single-day festivals get a star on their day.
  const festivalDays = useMemo(
    () =>
      new Set(
        (data?.festivals ?? [])
          .filter((f) => f.kind !== "no_weddings" && f.start === f.end)
          .map((f) => f.start),
      ),
    [data],
  );
  const today = istDay(new Date().toISOString());

  const found = results
    ? [
        ...results.filter((a) => a.status !== "cancelled"),
        ...results.filter((a) => a.status === "cancelled"),
      ]
    : null;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pr-9 pl-9"
          placeholder="Search a name, email, member ID or topic…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {text && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setText("")}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-accent"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {/* minmax(0,1fr), not 1fr: a long one-line title on a day (e.g. 1 Nov) must not grow the list column and squeeze the month to nothing. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* On a laptop the month stays put while the day's list scrolls. */}
        <Panel
          className="lg:sticky lg:top-20 lg:self-start"
          title={cursor.toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric",
          })}
          actions={
            <>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Previous month"
                onClick={() =>
                  setCursor(
                    new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1),
                  )
                }
              >
                <ChevronLeft />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Next month"
                onClick={() =>
                  setCursor(
                    new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1),
                  )
                }
              >
                <ChevronRight />
              </Button>
            </>
          }
        >
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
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
                    k === selected
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent",
                    k === today && k !== selected && "ring-2 ring-gold",
                  )}
                >
                  <span className="flex items-center gap-0.5">
                    {d.getDate()}
                    {festivalDays.has(k) && (
                      <Sparkles
                        aria-label="Festival"
                        className={cn(
                          "size-2.5",
                          k === selected
                            ? "text-primary-foreground"
                            : "text-gold",
                        )}
                      />
                    )}
                  </span>
                  <span className="flex h-1.5 gap-0.5">
                    {[...(info?.modules ?? [])].slice(0, 4).map((m) => (
                      <i
                        key={m}
                        className={cn(
                          "size-1.5 rounded-full",
                          k === selected ? "bg-primary-foreground" : DOT[m],
                        )}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {(Object.keys(DOT) as ModuleId[]).map((m) => (
              <span key={m} className="flex items-center gap-1">
                <i className={cn("size-2 rounded-full", DOT[m])} />
                {DOT_LABEL[m]}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <Sparkles className="size-2.5 text-gold" />
              Festival
            </span>
          </div>
        </Panel>

        {found ? (
          <div className="space-y-2">
            <h3 className="font-display text-xl font-bold">
              {found.length
                ? `${found.length}${found.length === 50 ? "+" : ""} found`
                : "Nothing found"}{" "}
              <span className="text-base font-normal text-muted-foreground">
                for “{q}”
              </span>
            </h3>
            {found.map((a) => (
              <Row
                key={a._id}
                showDate
                at={a.runAt ?? a.ranAt ?? a.createdAt}
                module={a.module}
                title={a.title}
                status={a.status}
                onOpen={() => setOpen({ kind: "action", action: a })}
              />
            ))}
            <PreviewDialog
              item={open}
              onClose={() => setOpen(null)}
              onChanged={() => setRefresh((x) => x + 1)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-2xl font-bold">
                {new Date(`${selected}T12:00:00`).toLocaleDateString("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </h3>
              {(coming.length > 0 || past.length > 0) && (
                <p className="text-xs text-muted-foreground">
                  {coming.length > 0 && <span className="font-semibold text-primary">{coming.length} coming up</span>}
                  {coming.length > 0 && past.length > 0 && " · "}
                  {past.length > 0 && `${past.length} done`}
                </p>
              )}
            </div>
            {dayFestivals.map((f) => (
              <div
                key={f.key}
                className={cn(
                  "rounded-2xl border px-4 py-3 text-sm",
                  KIND_STYLE[f.kind],
                )}
              >
                <p className="flex flex-wrap items-center gap-x-2 font-medium">
                  {f.name}
                  <span className="text-xs font-normal text-muted-foreground">
                    {KIND_LABEL[f.kind]} ·{" "}
                    {f.regions.length >= 4
                      ? "all languages"
                      : f.regions.join(", ")}
                    {f.start !== f.end &&
                      ` · ${new Date(`${f.start}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${new Date(`${f.end}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
                  </span>
                </p>
                {f.note && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {f.note}
                  </p>
                )}
              </div>
            ))}
            {coming.map((e) => (
              <Row
                key={e.key}
                at={e.at}
                module={e.module}
                title={e.title}
                status={e.status}
                onOpen={e.open}
              />
            ))}
            {dayRecurring.map((r) => (
              <div
                key={r.title}
                className="flex items-center gap-3 rounded-xl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground"
              >
                <Repeat className="size-3.5 shrink-0" />
                <span className="w-16 shrink-0 text-xs">{time(r.at)}</span>
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
              </div>
            ))}
            {past.map((e) => (
              <Row
                key={e.key}
                at={e.at}
                module={e.module}
                title={e.title}
                status={e.status}
                onOpen={e.open}
              />
            ))}
            {!coming.length &&
              !past.length &&
              !dayRecurring.length &&
              !dayFestivals.length && (
                <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                  Nothing done or planned on this day.
                </p>
              )}
            {cancelled.length > 0 && (
              <details className="rounded-2xl border border-dashed border-border px-4 py-3">
                <summary className="cursor-pointer text-sm text-muted-foreground">
                  Cancelled ({cancelled.length})
                </summary>
                <div className="mt-3 space-y-2 opacity-80">
                  {cancelled.map((e) => (
                    <Row
                      key={e.key}
                      at={e.at}
                      module={e.module}
                      title={e.title}
                      status={e.status}
                      onOpen={e.open}
                    />
                  ))}
                </div>
              </details>
            )}
            <PreviewDialog
              item={open}
              onClose={() => setOpen(null)}
              onChanged={reload}
            />
          </div>
        )}
      </div>
    </div>
  );
};
