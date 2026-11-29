import { useEffect, useState } from "react";
import { Megaphone, Search, Sparkles, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Empty, ErrorNote, Panel } from "./shared";
import { post, relative, useOps, type Overview } from "./opsUtils";

interface Accuracy {
  n: number;
  coverage: number | null;
}
interface AdsLanguage {
  name: string;
  budget: number;
  action: "raise" | "cut" | "hold" | "probe";
  to: number;
  nextCost: number | null;
  learning: boolean;
}
interface Prediction {
  kind: string;
  dueAt: string;
  actual: number | null;
}
interface Brain {
  adsMode: "shadow" | "live";
  adsShadowSince: string | null;
  adsLiveSince: string | null;
  models: {
    ads?: { at: string; value: number; languages: AdsLanguage[] };
    organic?: { at: string; learnedFrom: number; signups: number; picks: { day: number; language: string; idea: string; role: string }[] };
    seo?: { at: string; top: { kind: string; query: string; expectedClicks: number }[] };
  };
  accuracy: { ads: Accuracy; organic: Accuracy; seo: Accuracy };
  lastWeekly: { at: string; findings: { severity: string; text: string }[] } | null;
  architect: { nextAt?: string; summary?: string } | null;
  versions: { title: string; at: string; verdict?: string }[];
  predictions: Prediction[];
}

const inr = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "–" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }) : "");
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const IDEA: Record<string, string> = {
  why351: "Why ₹351, not free",
  community: "Your community",
  daughters: "For parents of daughters",
  how_it_works: "How it works",
  horoscope: "Horoscope & gothra",
  no_agents: "No agents or sales calls",
  answer: "Answering a family's question",
  festival: "Festival or wedding season",
  brand: "Who we are",
  pricing: "Our prices",
};
const ROLE: Record<string, string> = { proven: "works well", test: "trying it out", required: "every week" };
const ideaName = (k: string) => IDEA[k] ?? (k.startsWith("owner_") ? "Your idea" : k.replace(/_/g, " "));

/** "7 of 10 guesses came true", or when the first check is due. */
const trackRecord = (a: Accuracy, kind: string, predictions: Prediction[]) => {
  if (a.n && a.coverage != null) return `${Math.round(a.coverage * a.n)} of its last ${a.n} guesses came true.`;
  const next = predictions.filter((p) => p.kind === kind && p.actual == null).sort((x, y) => Date.parse(x.dueAt) - Date.parse(y.dueAt))[0];
  return next ? `First guesses are checked on ${date(next.dueAt)}.` : "It starts guessing with its first plan.";
};

const Area = ({ icon: Icon, title, status, children }: { icon: typeof Megaphone; title: string; status: string; children: React.ReactNode }) => (
  <Panel
    title={
      <span className="flex items-center gap-2">
        <Icon className="size-4 text-primary" /> {title}
      </span>
    }
    sub={status}
  >
    {children}
  </Panel>
);

/** The facts the agent may state (moved here from Settings, 29 Nov 2026). */
const FactsEditor = () => {
  const { data } = useOps<Overview>("/manage/ops/overview");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data?.brief != null) setBrief(data.brief);
  }, [data?.brief]);
  return (
    <details className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold">
        Facts the agent may say
        <span className="block text-xs font-normal text-muted-foreground">The only facts it uses in replies, comments and posts. Change it only if something about the site changes (prices, offers, contact).</span>
      </summary>
      <Textarea rows={12} value={brief} onChange={(e) => setBrief(e.target.value)} className="mt-3 font-mono text-xs" />
      <Button
        size="sm"
        className="mt-2"
        disabled={busy || !data}
        onClick={async () => {
          setBusy(true);
          try {
            await post("/manage/ops/config", { brief });
          } catch {
            /* toast shown */
          } finally {
            setBusy(false);
          }
        }}
      >
        Save
      </Button>
    </details>
  );
};

/**
 * Ops → Brain, in plain words: what the learning system is doing for Meta
 * ads, organic posts and SEO, how often its guesses come true, and what it
 * noticed this week. Nothing here needs the owner.
 */
export const BrainView = () => {
  const { data, error, loading } = useOps<Brain>("/manage/ops/brain");
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (loading || !data) return <Skeleton className="h-64 rounded-2xl" />;
  const { ads, organic, seo } = data.models;
  const takeOver = data.adsShadowSince ? new Date(Date.parse(data.adsShadowSince) + 14 * 86400000).toISOString() : null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-accent px-4 py-3 text-sm">
        <p className="font-semibold">It learns from every result and gets better each week.</p>
        <p className="text-muted-foreground">
          Before each decision it guesses what will happen, then checks the guess against what really happened and adjusts itself. You don't need to do anything here; you get a short WhatsApp report every Monday.
        </p>
      </div>

      <Area
        icon={Megaphone}
        title="Meta ads"
        status={`${
          data.adsMode === "live"
            ? "It moves the daily budget of each language itself, at most once a week, and never while Meta is still learning."
            : `Watching and learning for now; it starts moving budgets itself${takeOver ? ` from about ${date(takeOver)}` : ""}, once its guesses prove right.`
        } ${trackRecord(data.accuracy.ads, "ads.language", data.predictions)}`}
      >
        {ads?.languages?.length ? (
          <div className="space-y-2">
            {ads.languages.map((l) => (
              <div key={l.name} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-border px-3 py-2 text-sm">
                <p>
                  <b>{l.name.replace(/^SRK \| /, "")}</b> · {inr(l.budget)} a day
                  <span className="block text-xs text-muted-foreground">
                    One more member would cost about {inr(l.nextCost)}; a member is worth {inr(ads.value)} to us.
                  </span>
                </p>
                <p className={cn("text-xs font-semibold", l.action === "raise" && "text-success", l.action === "cut" && "text-destructive")}>
                  {l.action === "raise"
                    ? `Spend more: ${inr(l.to)} a day`
                    : l.action === "cut"
                      ? `Spend less: ${inr(l.to)} a day`
                      : l.action === "probe"
                        ? `Small test: ${inr(l.to)} a day`
                        : l.learning
                          ? "Wait: Meta is still learning"
                          : "Keep as it is"}
                  {data.adsMode !== "live" && l.action !== "hold" ? " (would)" : ""}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <Empty>Its first ad plan comes on Monday morning.</Empty>
        )}
      </Area>

      <Area
        icon={Sprout}
        title="Organic posts"
        status={`It picks each evening's message from what brought sign-ups before, and keeps trying a few new ones. ${trackRecord(data.accuracy.organic, "organic.post", data.predictions)}`}
      >
        {organic?.picks?.length ? (
          <ul className="space-y-1 text-sm">
            {organic.picks.map((p) => (
              <li key={`${p.day}-${p.idea}`} className="flex flex-wrap justify-between gap-x-3">
                <span>
                  {DAYS[p.day]} · {p.language}: <b>{ideaName(p.idea)}</b>
                </span>
                <span className="text-xs text-muted-foreground">{ROLE[p.role] ?? p.role}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>It picks next week's posts on Thursday.</Empty>
        )}
      </Area>

      <Area
        icon={Search}
        title="SEO (blog posts)"
        status={`Each week it writes or improves the blog post most likely to bring visitors from Google. ${trackRecord(data.accuracy.seo, "seo.change", data.predictions)}`}
      >
        {seo?.top?.length ? (
          <ul className="space-y-1 text-sm">
            {seo.top.slice(0, 5).map((c) => (
              <li key={c.query} className="flex flex-wrap justify-between gap-x-3">
                <span className="min-w-0">
                  {c.kind === "new" ? "New post" : "Improve post"}: <b>{c.query}</b>
                </span>
                <span className="text-xs text-muted-foreground">~{Math.max(1, Math.round(c.expectedClicks))} visits a month</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>It picks the next blog post on Monday.</Empty>
        )}
      </Area>

      <Panel title="What it noticed this week" sub={data.lastWeekly ? `Checked ${relative(data.lastWeekly.at)}.` : undefined}>
        {data.lastWeekly?.findings?.length ? (
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {data.lastWeekly.findings
              .filter((f) => f.severity !== "accuracy")
              .map((f, i) => (
                <li key={i} className={cn(f.severity === "money" && "text-destructive")}>
                  {f.text}
                </li>
              ))}
          </ul>
        ) : (
          <Empty>Its first report comes on Monday.</Empty>
        )}
      </Panel>

      <Area
        icon={Sparkles}
        title="It improves itself"
        status={`Once a month it looks at how its guesses went and, if it finds a better way, upgrades its own thinking. A change stays only if results get better. ${data.architect?.nextAt ? `Next look: ${date(data.architect.nextAt)}.` : "First look: about 4 weeks after it started."}`}
      >
        {data.versions.length ? (
          <ul className="space-y-1 text-sm">
            {data.versions.map((v) => (
              <li key={`${v.title}-${v.at}`}>
                {date(v.at)}: {v.title}
                {v.verdict ? <span className="text-xs text-muted-foreground"> ({v.verdict === "kept" ? "kept: it helped" : "undone"})</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{data.architect?.summary || "No upgrades yet."}</p>
        )}
      </Area>

      <FactsEditor />
    </div>
  );
};
