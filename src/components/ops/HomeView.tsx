import { useState } from "react";
import { Brain, CalendarDays, History, Loader2, Power, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ActionCard } from "./shared";
import { CalendarView } from "./CalendarView";
import { ActivityView } from "./ActivityView";
import { BrainView } from "./BrainView";
import { post, type Overview } from "./opsUtils";

/**
 * The agent's home (everything was merged in here, 29 Nov 2026): whether it's
 * running, anything that needs the owner, fresh alerts, then the calendar,
 * the history and how it's learning.
 */
export const HomeView = ({ overview, reload }: { overview: Overview; reload: () => void }) => {
  const [tab, setTab] = useState<"calendar" | "history" | "learning">("calendar");
  const [busy, setBusy] = useState(false);
  const auto = overview.automation;
  const feed = overview.feed;
  const needsYou = feed.filter((a) => a.status === "needs_you");
  // Alerts from the last 3 days that nobody closed and the agent hasn't marked resolved.
  const alerts = feed.filter((a) => a.status === "info" && !a.payload?.resolvedAt && Date.now() - Date.parse(a.createdAt) < 3 * 86400000);

  const runNow = async () => {
    setBusy(true);
    try {
      await post("/manage/ops/automation/start");
      reload();
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm">
        <span className="flex items-center gap-2">
          <span className={cn("size-2.5 rounded-full", auto?.healthy ? "bg-success" : auto?.stalled || !auto?.ready ? "bg-destructive" : "bg-gold")} />
          {auto?.healthy
            ? `The agent is running · last checked ${auto.lastTickMinutes ?? 0} min ago`
            : auto?.stalled
              ? `The agent hasn't checked in ${auto.lastTickMinutes} min (it should every 15): press Run now`
              : "The agent is starting"}
        </span>
        <Button size="xs" variant="outline" disabled={busy} onClick={runNow}>
          {busy ? <Loader2 className="animate-spin" /> : <Power />} Run now
        </Button>
      </div>

      {needsYou.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-display text-lg font-bold">
            Needs you <span className="text-sm font-normal text-muted-foreground">{needsYou.length}</span>
          </h3>
          {needsYou.map((a) => (
            <ActionCard key={a._id} action={a} onChanged={reload} />
          ))}
        </section>
      )}

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <div key={a._id} className={cn("flex items-start gap-2 rounded-2xl px-4 py-3 text-sm", a.priority === "urgent" ? "bg-destructive text-white" : "bg-accent")}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.title}</p>
                <p className={cn("break-words text-xs", a.priority === "urgent" ? "text-white/85" : "text-muted-foreground")}>{a.reason}</p>
              </div>
              <button
                type="button"
                title="Mark as done"
                aria-label="Mark as done"
                onClick={() => post(`/manage/ops/actions/${a._id}/dismiss`, {}, true).then(reload).catch(() => {})}
                className={cn("-mr-1 shrink-0 rounded-full p-1", a.priority === "urgent" ? "hover:bg-white/20" : "hover:bg-black/5")}
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="inline-flex rounded-xl border border-border p-0.5" role="tablist" aria-label="Calendar, history or learning">
        {(
          [
            ["calendar", "Calendar", CalendarDays],
            ["history", "History", History],
            ["learning", "How it's learning", Brain],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium", tab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      {tab === "calendar" ? <CalendarView /> : tab === "history" ? <ActivityView /> : <BrainView />}
    </div>
  );
};
