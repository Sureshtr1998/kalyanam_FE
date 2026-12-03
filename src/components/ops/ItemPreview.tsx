import { useState } from "react";
import {
  ArrowUpRight,
  Brain,
  CalendarClock,
  Check,
  Globe,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  Pencil,
  Search,
  Send,
  Sparkles,
  Sprout,
  ThumbsUp,
  Undo2,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { post, when, type MemberMail, type ModuleId, type OpsAction } from "./opsUtils";
import { TheirMail } from "./shared";

/*
 * The calendar's rows and the preview that opens on a tap: an organic post or
 * an ad as people will see it, a mail as a conversation, a blog change as its
 * links. Decisions (winning, losing, budgets) stay with the agent; this only
 * shows what goes out (owner, 29 Nov 2026).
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
  /** "post" (7:30 pm), "safety" (12:30 pm) or "story" (8:30 am). */
  kind?: string;
}

interface Creative {
  imageUrl?: string;
  primaryText?: string;
  title?: string;
  translation?: string;
  language?: string;
  audience?: string;
}

/** The comment behind a comment card: who wrote what, where and when. */
export interface CardComment {
  platform: string;
  author: string | null;
  text: string;
  at: string | null;
  category: string | null;
  status: string | null;
  language: string | null;
  url: string | null;
}

export type PreviewAction = OpsAction & { creatives?: Creative[]; mail?: MemberMail; comment?: CardComment };

const COMMENT_LABEL: Record<string, { label: string; cls: string }> = {
  hate: { label: "Hate", cls: "bg-destructive/10 text-destructive" },
  spam: { label: "Spam", cls: "bg-gold/20 text-gold-foreground" },
  question: { label: "Question", cls: "bg-chart-4/15 text-chart-4" },
  praise: { label: "Praise", cls: "bg-success/15 text-success" },
};

/** A comment as it looked on Facebook or Instagram (owner, 4 Dec 2026: see what hidden comments said). */
const CommentMock = ({ c }: { c: CardComment }) => {
  const tag = c.category ? COMMENT_LABEL[c.category] : null;
  const where = c.platform === "instagram" ? "Instagram" : "Facebook";
  const name = c.author || "Someone";
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="rounded-2xl rounded-tl-sm bg-muted px-3.5 py-2.5">
            <p className="text-sm font-semibold">{name}</p>
            <p className="break-words text-sm whitespace-pre-wrap">{c.text || "(no text)"}</p>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted-foreground">
            <span>{where}{c.at ? ` · ${when(c.at)}` : ""}</span>
            {tag && <span className={cn("rounded-full px-2 py-0.5 font-semibold", tag.cls)}>{tag.label}</span>}
            {c.status === "hidden" && <span>Hidden from others</span>}
            {c.status === "deleted" && <span>Deleted</span>}
            {c.url && (
              <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">
                Open the post <ArrowUpRight className="size-3" />
              </a>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

/** Each area's icon and colours (only the four the owner follows get a strong colour). */
const AREA: Record<string, { icon: typeof Megaphone; label: string; tint: string }> = {
  ads: { icon: Megaphone, label: "Meta ads", tint: "bg-primary/10 text-primary" },
  organic: { icon: Sprout, label: "Organic post", tint: "bg-success/15 text-success" },
  seo: { icon: Search, label: "Blog (SEO)", tint: "bg-chart-4/15 text-chart-4" },
  brain: { icon: Brain, label: "Learning system", tint: "bg-deep/10 text-deep" },
  support: { icon: Mail, label: "Mail", tint: "bg-muted text-muted-foreground" },
  comments: { icon: MessageCircle, label: "Comment", tint: "bg-muted text-muted-foreground" },
  tools: { icon: Wrench, label: "Tools", tint: "bg-muted text-muted-foreground" },
};
const area = (m: string) => AREA[m] ?? { icon: Wrench, label: m, tint: "bg-muted text-muted-foreground" };

const STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-primary/10 text-primary" },
  running: { label: "Running", cls: "bg-primary/10 text-primary" },
  shadow: { label: "Practice", cls: "bg-muted text-muted-foreground" },
  needs_you: { label: "Needs you", cls: "bg-destructive/10 text-destructive" },
  done: { label: "Done", cls: "bg-success/15 text-success" },
  published: { label: "Posted", cls: "bg-success/15 text-success" },
  failed: { label: "Failed", cls: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground line-through decoration-1" },
  design: { label: "Being designed", cls: "bg-gold/20 text-gold-foreground" },
  idea: { label: "Idea", cls: "bg-muted text-muted-foreground" },
  info: { label: "Alert", cls: "bg-accent text-foreground" },
};
const Chip = ({ status }: { status: string }) => {
  const s = STATUS[status] ?? { label: status, cls: "bg-muted text-muted-foreground" };
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold", s.cls)}>{s.label}</span>;
};

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");

/** One line on the calendar: area icon, time, title, status. A tap opens the preview. */
export const Row = ({ at, module, title, status, onOpen, showDate }: { at?: string; module: ModuleId; title: string; status: string; onOpen: () => void; showDate?: boolean }) => {
  const a = area(module);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 text-left text-sm shadow-xs transition-all hover:-translate-y-px hover:border-primary/30 hover:shadow-md"
    >
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", a.tint)}>
        <a.icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate font-medium", status === "cancelled" && "text-muted-foreground line-through decoration-1")}>{title}</span>
        <span className="block text-xs text-muted-foreground">
          {showDate ? when(at) : time(at)} · {a.label}
        </span>
      </span>
      <Chip status={status} />
    </button>
  );
};

/** The page's own header line, as on Facebook and Instagram. */
const PageHeader = ({ sub }: { sub: string }) => (
  <div className="flex items-center gap-2.5 p-3">
    <img src="/logo.png" alt="" className="size-10 rounded-full bg-secondary object-contain p-0.5 ring-1 ring-border" />
    <div className="min-w-0">
      <p className="text-sm leading-tight font-semibold">Seetha Rama Kalyana</p>
      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        {sub} · <Globe className="size-3" />
      </p>
    </div>
  </div>
);

const NoImage = ({ text }: { text: string }) => (
  <div className="flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-secondary to-accent text-sm text-muted-foreground">{text}</div>
);

/** An organic post as it will appear on the Page. */
const PostMock = ({ p }: { p: CalendarPost }) => (
  <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
    <PageHeader sub={when(p.publishAt)} />
    <p className="px-3 pb-3 text-sm whitespace-pre-wrap">{p.caption}</p>
    {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-full" /> : <NoImage text={p.status === "cancelled" ? "Cancelled before its image was made" : "Image being designed"} />}
    <div className="flex justify-around border-t border-border px-3 py-2 text-xs font-medium text-muted-foreground">
      <span className="flex items-center gap-1.5"><ThumbsUp className="size-3.5" /> Like</span>
      <span className="flex items-center gap-1.5"><MessageCircle className="size-3.5" /> Comment</span>
      <span className="flex items-center gap-1.5"><ArrowUpRight className="size-3.5" /> Share</span>
    </div>
  </div>
);

/** A new ad as people will see it in their feed. */
const AdMock = ({ c, n }: { c: Creative; n: number }) => (
  <div className="space-y-2">
    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      Version {n}
      {c.audience ? ` · ${c.audience}` : ""}
    </p>
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <PageHeader sub="Sponsored" />
      <p className="px-3 pb-3 text-sm whitespace-pre-wrap">{c.primaryText}</p>
      {c.imageUrl ? <img src={c.imageUrl} alt="" className="w-full" loading="lazy" /> : <NoImage text="Image being designed" />}
      <div className="flex items-center justify-between gap-3 bg-muted/60 px-3 py-2.5">
        <p className="line-clamp-2 text-sm font-semibold">{c.title}</p>
        <span className="shrink-0 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold">Sign up</span>
      </div>
    </div>
    {c.translation && (
      <details className="rounded-xl bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium">In English</summary>
        <p className="mt-1 whitespace-pre-wrap">{c.translation}</p>
      </details>
    )}
  </div>
);

/** The preview's frame: area badge, title, when and status; the body; an action bar. */
const Frame = ({
  module,
  title,
  meta,
  status,
  wide,
  footer,
  children,
}: {
  module: ModuleId;
  title: string;
  meta: string;
  status: string;
  wide?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const a = area(module);
  return (
    // A column that always fits the screen: the header and the action bar stay put, only the middle scrolls.
    <DialogContent
      // Don't land focus on the first button ("Cancel this"): it looked selected.
      onOpenAutoFocus={(e) => e.preventDefault()}
      className={cn(
        "flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-h-[calc(100dvh-3rem)]",
        wide ? "sm:max-w-3xl" : "sm:max-w-xl"
      )}
    >
      <div className="shrink-0 border-b border-border bg-gradient-to-b from-secondary/60 to-background px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", a.tint)}>
          <a.icon className="size-3.5" /> {a.label}
        </span>
        <DialogTitle className="mt-2 line-clamp-2 pr-8 font-display text-xl leading-tight font-bold sm:text-2xl">{title}</DialogTitle>
        <DialogDescription className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
          <span className="flex items-center gap-1.5">
            <CalendarClock className="size-4" /> {meta}
          </span>
          <Chip status={status} />
        </DialogDescription>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>
      {footer && (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {footer}
        </div>
      )}
    </DialogContent>
  );
};

/** Cancel for one of the agent's posts that hasn't gone out (also takes it off Facebook). */
const CancelPost = ({ p, onClose, onChanged }: { p: CalendarPost; onClose: () => void; onChanged: () => void }) => {
  const [busy, setBusy] = useState(false);
  if (["published", "cancelled"].includes(p.status) || Date.parse(p.publishAt) <= Date.now()) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      className="mr-auto text-muted-foreground"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await post(`/manage/ops/posts/${p._id}/cancel`);
          onChanged();
          onClose();
        } catch {
          /* toast shown */
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <X />} Cancel this
    </Button>
  );
};

/** What a scheduled or done item will look like. */
export const PreviewDialog = ({ item, onClose, onChanged }: { item: { kind: "post"; post: CalendarPost } | { kind: "action"; action: PreviewAction } | null; onClose: () => void; onChanged: () => void }) => {
  if (!item) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {item.kind === "post" ? (
        <Frame
          module="organic"
          title={`${item.post.language} post`}
          meta={`${when(item.post.publishAt)} · ${(item.post.platforms ?? ["facebook"]).map((x) => (x === "instagram" ? "Instagram" : "Facebook")).join(" & ")}`}
          status={item.post.status}
          footer={<CancelPost p={item.post} onClose={onClose} onChanged={onChanged} />}
        >
          <PostMock p={item.post} />
        </Frame>
      ) : (
        <ActionPreview action={item.action} onClose={onClose} onChanged={onChanged} />
      )}
    </Dialog>
  );
};

/**
 * An action's preview. A mail shows as a conversation (their mail, our reply);
 * a reply that hasn't gone can still be edited, and "Format my mail" turns
 * rough notes into a proper mail in the member's language (nothing added).
 */
const ActionPreview = ({ action: a, onClose, onChanged }: { action: PreviewAction; onClose: () => void; onChanged: () => void }) => {
  const field = typeof a.payload?.draft === "string" ? "draft" : typeof a.payload?.reply === "string" ? "reply" : null;
  const [text, setText] = useState(field ? String(a.payload?.[field] ?? "") : "");
  const [editing, setEditing] = useState(false);
  const [beforeFormat, setBeforeFormat] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const urls = ((a.payload?.urls as string[] | undefined) ?? []).filter((u) => typeof u === "string");
  const open = ["scheduled", "shadow", "idea", "needs_you"].includes(a.status);
  const canCancel = ["scheduled", "shadow", "idea"].includes(a.status);

  const act = async (key: string, fn: () => Promise<unknown>, close = false) => {
    setBusy(key);
    try {
      await fn();
      onChanged();
      if (close) onClose();
    } catch {
      /* toast shown */
    } finally {
      setBusy(null);
    }
  };
  const formatMail = () =>
    act("format", async () => {
      const r = await post<{ draft: string }>(`/manage/ops/actions/${a._id}/format`, { text }, true, 120000);
      setBeforeFormat(text);
      setText(r.draft);
    });

  // A card that waits for the owner (not a mail or a refund): approve it from here.
  const approvable = a.status === "needs_you" && !field && a.type !== "support.refund";
  const footer =
    approvable ? (
      <Button size="sm" disabled={!!busy} onClick={() => act("approve", () => post(`/manage/ops/actions/${a._id}/run`), true)}>
        {busy === "approve" ? <Loader2 className="animate-spin" /> : <Check />} Approve & start
      </Button>
    ) : open && !editing ? (
      <>
        {canCancel && (
          <Button size="sm" variant="ghost" className="mr-auto text-muted-foreground" disabled={!!busy} onClick={() => act("cancel", () => post(`/manage/ops/actions/${a._id}/cancel`), true)}>
            {busy === "cancel" ? <Loader2 className="animate-spin" /> : <X />} Cancel this
          </Button>
        )}
        {field && (
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
        )}
        {field && a.status !== "idea" && (
          <Button size="sm" disabled={!!busy} onClick={() => act("send", () => post(`/manage/ops/actions/${a._id}/run`), true)}>
            {busy === "send" ? <Loader2 className="animate-spin" /> : <Send />}{" "}
            {a.type === "support.verify" ? "Verify & send now" : a.type === "support.profile_change" ? "Change & send now" : "Send now"}
          </Button>
        )}
      </>
    ) : editing ? (
      <>
        <Button size="sm" variant="ghost" className="mr-auto" onClick={() => setEditing(false)}>
          Back
        </Button>
        {beforeFormat !== null && (
          <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => { setText(beforeFormat); setBeforeFormat(null); }}>
            <Undo2 /> Undo format
          </Button>
        )}
        {field === "draft" && (
          <Button size="sm" variant="outline" disabled={!!busy || text.trim().length < 5} onClick={formatMail}>
            {busy === "format" ? <Loader2 className="animate-spin" /> : <Sparkles />} {busy === "format" ? "Formatting…" : "Format my mail"}
          </Button>
        )}
        <Button size="sm" disabled={!!busy} onClick={() => act("save", async () => { await post(`/manage/ops/actions/${a._id}`, { [field!]: text }); setEditing(false); setBeforeFormat(null); })}>
          {busy === "save" ? <Loader2 className="animate-spin" /> : <Check />} Save
        </Button>
      </>
    ) : null;

  return (
    <Frame
      module={a.module}
      title={a.title}
      meta={a.ranAt ? `Done ${when(a.ranAt)}` : a.runAt ? `Goes out ${when(a.runAt)}` : `Created ${when(a.createdAt)}`}
      status={a.status}
      wide={(a.creatives?.length ?? 0) > 1}
      footer={footer}
    >
      {a.creatives?.length ? (
        <div className={cn("grid gap-5", a.creatives.length > 1 && "sm:grid-cols-2")}>
          {a.creatives.map((c, i) => (
            <AdMock key={i} c={c} n={i + 1} />
          ))}
        </div>
      ) : null}

      {urls.length > 0 && (
        <div className="space-y-2">
          {urls.slice(0, 5).map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-primary/40">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-chart-4/15 text-chart-4">
                <Globe className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{u.replace(/^https?:\/\/(www\.)?/, "")}</span>
                <span className="text-xs text-muted-foreground">Open the post</span>
              </span>
              <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-primary" />
            </a>
          ))}
        </div>
      )}

      {a.mail && <TheirMail mail={a.mail} />}
      {a.comment && <CommentMock c={a.comment} />}

      {field &&
        (editing ? (
          <div className="space-y-2">
            {field === "draft" && (
              <p className="rounded-xl bg-secondary/60 px-3 py-2 text-xs text-secondary-foreground">
                Write in your own words, then press <b>Format my mail</b>: it becomes a proper mail in the member's language, with nothing added. Check it, then Save.
              </p>
            )}
            <Textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setBeforeFormat(null);
              }}
              rows={14}
              className="rounded-2xl text-sm"
            />
          </div>
        ) : (
          text && (
            <div className={cn("rounded-2xl border border-primary/20 bg-primary/[0.04] p-4", (a.mail || a.comment) && "ml-6 rounded-tr-sm")}>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Send className="size-3.5" /> {a.mail || a.comment ? "Our reply" : "Message"}
                {a.payload?.to ? <span className="font-normal text-muted-foreground">· to {a.payload.to}</span> : null}
              </p>
              <p className="text-sm whitespace-pre-wrap">{text}</p>
            </div>
          )
        ))}

      {a.comment && !text && <p className="rounded-2xl bg-muted/50 p-3 text-xs text-muted-foreground">{a.effect}</p>}
      {!a.creatives?.length && !urls.length && !text && !a.mail && !a.comment && <p className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">{a.effect || a.reason}</p>}
      {a.status === "failed" && a.error && <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">{a.error}</p>}
    </Frame>
  );
};
