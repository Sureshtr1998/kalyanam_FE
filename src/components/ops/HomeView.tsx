import { useState } from "react";
import { Brain, CalendarDays, Eye, Loader2, MessageCircle, Power, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ActionCard } from "./shared";
import { CalendarView } from "./CalendarView";
import { BrainView } from "./BrainView";
import { PreviewDialog, type PreviewAction } from "./ItemPreview";
import { ToolsView } from "./ToolsView";
import { AskView } from "./AskView";
import { post, type Overview } from "./opsUtils";

/**
 * The agent's home (everything was merged in here, 29 Nov 2026): whether it's
 * running, anything that needs the owner, fresh alerts, then the calendar,
 * the history and how it's learning.
 */
export const HomeView = ({
  overview,
  reload,
}: {
  overview: Overview;
  reload: () => void;
}) => {
  const [tab, setTab] = useState<"calendar" | "learning" | "tools" | "ask">("calendar");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewAction | null>(null);
  const auto = overview.automation;
  const feed = overview.feed;
  const needsYou = feed.filter((a) => a.status === "needs_you");
  // Alerts from the last 3 days that nobody closed and the agent hasn't marked resolved.
  const alerts = feed.filter(
    (a) =>
      a.status === "info" &&
      !a.payload?.resolvedAt &&
      Date.now() - Date.parse(a.createdAt) < 3 * 86400000,
  );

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex max-w-full overflow-x-auto rounded-full bg-muted p-1"
          role="tablist"
          aria-label="Calendar, learning, tools or ask"
        >
          {(
            [
              ["calendar", "Calendar", CalendarDays],
              ["learning", "Learning", Brain],
              ["tools", "Tools", Wrench],
              ["ask", "Ask", MessageCircle],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-all sm:px-4",
                tab === id
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium",
              auto?.healthy
                ? "bg-success/10 text-success"
                : auto?.stalled || !auto?.ready
                  ? "bg-destructive/10 text-destructive"
                  : "bg-gold/15 text-gold-foreground",
            )}
          >
            <span className="relative flex size-2">
              {auto?.healthy && (
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
              )}
              <span
                className={cn(
                  "relative inline-flex size-2 rounded-full",
                  auto?.healthy
                    ? "bg-success"
                    : auto?.stalled || !auto?.ready
                      ? "bg-destructive"
                      : "bg-gold",
                )}
              />
            </span>
            {auto?.healthy
              ? `Running · checked ${auto.lastTickMinutes ?? 0} min ago`
              : auto?.stalled
                ? `Not checked in ${auto.lastTickMinutes} min: press Run now`
                : "Starting"}
          </span>
          <Button
            size="xs"
            variant="outline"
            className="rounded-full"
            disabled={busy}
            onClick={runNow}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Power />} Run now
          </Button>
        </div>
      </div>

      {needsYou.length > 0 && (
        <section className="space-y-3 rounded-3xl border border-destructive/20 bg-destructive/[0.03] p-4">
          <h3 className="flex items-center gap-2 font-display text-xl font-bold">
            Needs you
            <span className="rounded-full bg-destructive px-2 py-0.5 font-sans text-xs font-bold text-white">
              {needsYou.length}
            </span>
          </h3>
          {needsYou.map((a) => (
            <div key={a._id} className="space-y-2">
              <ActionCard action={a} onChanged={reload} />
              {((a as PreviewAction).creatives?.length ?? 0) > 0 && (
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => setPreview(a as PreviewAction)}>
                  <Eye /> See the ads
                </Button>
              )}
            </div>
          ))}
          <PreviewDialog item={preview ? { kind: "action", action: preview } : null} onClose={() => setPreview(null)} onChanged={reload} />
        </section>
      )}

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <div
              key={a._id}
              className={cn(
                "flex items-start gap-2 rounded-2xl px-4 py-3 text-sm",
                a.priority === "urgent"
                  ? "bg-destructive text-white"
                  : "bg-accent",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.title}</p>
                <p
                  className={cn(
                    "break-words text-xs",
                    a.priority === "urgent"
                      ? "text-white/85"
                      : "text-muted-foreground",
                  )}
                >
                  {a.reason}
                </p>
              </div>
              <button
                type="button"
                title="Mark as done"
                aria-label="Mark as done"
                onClick={() =>
                  post(`/manage/ops/actions/${a._id}/dismiss`, {}, true)
                    .then(reload)
                    .catch(() => {})
                }
                className={cn(
                  "-mr-1 shrink-0 rounded-full p-1",
                  a.priority === "urgent"
                    ? "hover:bg-white/20"
                    : "hover:bg-black/5",
                )}
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "calendar" ? <CalendarView /> : tab === "learning" ? <BrainView /> : tab === "tools" ? <ToolsView /> : <AskView />}
    </div>
  );
};
