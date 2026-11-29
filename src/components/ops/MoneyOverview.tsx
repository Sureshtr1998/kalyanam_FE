import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Panel, Prose } from "./shared";
import { inr, num, useOps, type Overview } from "./opsUtils";

interface Growth {
  months: { month: string; actual: { members: number; revenue: number; spend: number } | null; projected: { members: number; revenue: number; spend: number } | null; target: { members: number | null; revenue: number | null } }[];
  quarter: { label: string; members: number; revenue: number; spend: number; targetMembers: number; targetRevenue: number };
  year: { label: string; members: number; revenue: number; spend: number; targetMembers: number; targetRevenue: number };
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

/** Expected vs actual for month, quarter and year. */
const GrowthPanel = () => {
  const { data } = useOps<Growth>("/manage/ops/growth");
  if (!data) return null;
  const month = data.months.find((m) => m.projected);
  const rows = [
    { label: "This month (projected)", members: month?.projected?.members ?? 0, revenue: month?.projected?.revenue ?? 0, tm: month?.target.members ?? 0, tr: month?.target.revenue ?? 0 },
    { label: data.quarter.label, members: data.quarter.members, revenue: data.quarter.revenue, tm: data.quarter.targetMembers, tr: data.quarter.targetRevenue },
    { label: data.year.label, members: data.year.members, revenue: data.year.revenue, tm: data.year.targetMembers, tr: data.year.targetRevenue },
  ];
  const last6 = data.months.filter((m) => m.actual).slice(-6);
  const max = Math.max(1, ...last6.map((m) => Math.max(m.actual?.revenue ?? 0, m.target.revenue ?? 0, m.projected?.revenue ?? 0)));
  return (
    <Panel title="Growth: expected vs actual" sub="This month is projected from how it's going so far.">
      <div className="grid gap-2 sm:grid-cols-3">
        {rows.map((r) => {
          const p = pct(r.revenue, r.tr);
          return (
            <div key={r.label} className="rounded-xl bg-muted/60 p-3">
              <p className="text-xs font-semibold text-muted-foreground">{r.label}</p>
              <p className="mt-1 text-lg font-bold">{inr(r.revenue)}</p>
              <p className="text-xs text-muted-foreground">{num(r.members)} members{r.tm ? ` · target ${num(r.tm)}` : ""}</p>
              {p != null && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
                  <div className={cn("h-full rounded-full", p >= 100 ? "bg-success" : p >= 75 ? "bg-gold" : "bg-destructive")} style={{ width: `${Math.min(100, p)}%` }} />
                </div>
              )}
              {p != null && <p className="mt-1 text-[11px] text-muted-foreground">{p}% of {inr(r.tr)} target</p>}
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex h-24 items-end gap-2">
        {last6.map((m) => {
          const v = m.projected?.revenue ?? m.actual?.revenue ?? 0;
          return (
            <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="relative w-full flex-1">
                {m.target.revenue ? <div className="absolute inset-x-0 border-t-2 border-dashed border-gold" style={{ bottom: `${(m.target.revenue / max) * 100}%` }} /> : null}
                <div className={cn("absolute inset-x-1 bottom-0 rounded-t-md", m.projected ? "bg-primary/40" : "bg-primary/80")} style={{ height: `${(v / max) * 100}%` }} title={`${m.month}: ${inr(v)}`} />
              </div>
              <span className="text-[10px] text-muted-foreground">{m.month.slice(5)}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Bars: revenue (light = projected). Dashed line: target.</p>
    </Panel>
  );
};

/**
 * The agent's numbers that belong with the business overview (moved here from
 * Ops → Today, 29 Nov 2026): growth against targets, the weekly review and
 * what the agent's AI costs.
 */
export const MoneyOverview = () => {
  const { data } = useOps<Overview>("/manage/ops/overview");
  return (
    <div className="space-y-4">
      <GrowthPanel />
      {data?.weekly && (
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Sparkles className="size-4 text-gold" /> Weekly review
            </span>
          }
          sub={`Week of ${data.weekly.period}`}
        >
          <Prose text={data.weekly.body} />
        </Panel>
      )}
      {data?.claude && (
        <p className="text-xs text-muted-foreground">
          The agent's AI (Claude) cost {inr(data.claude.monthUsd * data.claude.inrRate)} this month · {inr(data.claude.totalUsd * data.claude.inrRate)} so far · it stops at{" "}
          {inr(data.claude.budgetUsd * data.claude.inrRate)} a month.
        </p>
      )}
    </div>
  );
};
