import { useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { DOT, post, when, type ModuleId, type OpsAction } from "./opsUtils";

/*
 * The calendar's short rows and the preview that opens on a tap: an organic
 * post or an ad as it will look, a blog post's link, a mail reply's text.
 * Decisions (winning, losing, budgets) stay with the agent; this only shows
 * what will go out (owner, 29 Nov 2026).
 */

export interface CalendarPost {
  _id: string;
  publishAt: string;
  language: string;
  topic: string;
  caption: string;
  imageUrl: string;
  status: string;
  platforms?: string[];
}

interface Creative {
  imageUrl?: string;
  primaryText?: string;
  title?: string;
  translation?: string;
  language?: string;
  audience?: string;
}

export type PreviewAction = OpsAction & { creatives?: Creative[] };

const STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-primary/10 text-primary" },
  running: { label: "Running", cls: "bg-primary/10 text-primary" },
  shadow: { label: "Practice", cls: "bg-muted text-muted-foreground" },
  needs_you: { label: "Needs you", cls: "bg-destructive/10 text-destructive" },
  done: { label: "Done", cls: "bg-success/15 text-success" },
  published: { label: "Posted", cls: "bg-success/15 text-success" },
  failed: { label: "Failed", cls: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground" },
  design: { label: "Being designed", cls: "bg-gold/15 text-gold-foreground" },
  idea: { label: "Idea", cls: "bg-muted text-muted-foreground" },
  info: { label: "Alert", cls: "bg-accent text-foreground" },
};
const Chip = ({ status }: { status: string }) => {
  const s = STATUS[status] ?? { label: status, cls: "bg-muted text-muted-foreground" };
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", s.cls)}>{s.label}</span>;
};

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");

/** One short line; a tap opens the preview. */
export const Row = ({ at, module, title, status, onOpen, showDate }: { at?: string; module: ModuleId; title: string; status: string; onOpen: () => void; showDate?: boolean }) => (
  <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm hover:bg-accent">
    <i className={cn("size-2 shrink-0 rounded-full", DOT[module] ?? "bg-muted-foreground/40")} />
    <span className={cn("shrink-0 text-xs text-muted-foreground", showDate ? "w-28" : "w-16")}>{showDate ? when(at) : time(at)}</span>
    <span className="min-w-0 flex-1 truncate">{title}</span>
    <Chip status={status} />
  </button>
);

const AdCard = ({ c }: { c: Creative }) => (
  <div className="overflow-hidden rounded-xl border border-border bg-card">
    <p className="px-3 pt-3 text-sm whitespace-pre-wrap">{c.primaryText}</p>
    {c.imageUrl ? <img src={c.imageUrl} alt="" className="mt-2 w-full" loading="lazy" /> : <div className="mt-2 flex aspect-square items-center justify-center bg-accent text-xs text-muted-foreground">Image being designed</div>}
    {c.title && <p className="px-3 py-2 text-sm font-semibold">{c.title}</p>}
    {c.translation && (
      <details className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer">In English</summary>
        <p className="mt-1 whitespace-pre-wrap">{c.translation}</p>
      </details>
    )}
  </div>
);

/** What a scheduled or done item will look like. */
export const PreviewDialog = ({ item, onClose, onChanged }: { item: { kind: "post"; post: CalendarPost } | { kind: "action"; action: PreviewAction } | null; onClose: () => void; onChanged: () => void }) => {
  const [busy, setBusy] = useState(false);
  if (!item) return null;

  const cancel = async (id: string) => {
    setBusy(true);
    try {
      await post(`/manage/ops/actions/${id}/cancel`);
      onChanged();
      onClose();
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  if (item.kind === "post") {
    const p = item.post;
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{p.language} post</DialogTitle>
            <DialogDescription>
              {when(p.publishAt)} · {(p.platforms ?? ["facebook"]).map((x) => (x === "instagram" ? "Instagram" : "Facebook")).join(" & ")} · <Chip status={p.status} />
            </DialogDescription>
          </DialogHeader>
          {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-full rounded-xl" /> : <div className="flex aspect-[4/5] items-center justify-center rounded-xl bg-accent text-sm text-muted-foreground">Image being designed</div>}
          <p className="text-sm whitespace-pre-wrap">{p.caption}</p>
        </DialogContent>
      </Dialog>
    );
  }

  const a = item.action;
  const urls = ((a.payload?.urls as string[] | undefined) ?? []).filter((u) => typeof u === "string");
  const draft = typeof a.payload?.draft === "string" ? a.payload.draft : typeof a.payload?.reply === "string" ? a.payload.reply : null;
  const canCancel = ["scheduled", "shadow", "idea"].includes(a.status);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6">{a.title}</DialogTitle>
          <DialogDescription>
            {a.ranAt ? `Done ${when(a.ranAt)}` : a.runAt ? `Runs ${when(a.runAt)}` : `Created ${when(a.createdAt)}`} · <Chip status={a.status} />
          </DialogDescription>
        </DialogHeader>

        {a.creatives?.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {a.creatives.map((c, i) => (
              <AdCard key={i} c={c} />
            ))}
          </div>
        ) : null}

        {urls.length > 0 && (
          <div className="space-y-1">
            {urls.slice(0, 5).map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                <ExternalLink className="size-3.5" /> {u.replace(/^https?:\/\/(www\.)?/, "")}
              </a>
            ))}
          </div>
        )}

        {draft && (
          <div className="rounded-xl bg-muted/60 p-3">
            <p className="mb-1 text-xs font-semibold text-muted-foreground">{a.payload?.to ? `To ${a.payload.to}` : "Message"}</p>
            <p className="text-sm whitespace-pre-wrap">{draft}</p>
          </div>
        )}

        {!a.creatives?.length && !urls.length && !draft && <p className="text-sm text-muted-foreground">{a.effect || a.reason}</p>}
        {a.status === "failed" && a.error && <p className="text-xs text-destructive">{a.error}</p>}

        {canCancel && (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => cancel(a._id)}>
              {busy ? <Loader2 className="animate-spin" /> : null} Cancel this
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
