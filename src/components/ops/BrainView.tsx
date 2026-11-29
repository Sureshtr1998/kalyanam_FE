import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Empty, ErrorNote, Kpi, Panel } from "./shared";
import { relative, useOps } from "./opsUtils";
import { AlgorithmView } from "./AlgorithmView";

interface Accuracy {
  n: number;
  coverage: number | null;
  medianError: number | null;
  bias: number | null;
}
interface AdsLanguage {
  name: string;
  budget: number;
  action: "raise" | "cut" | "hold" | "probe";
  to: number;
  nextCost: number | null;
  best: number | null;
  sure: number | null;
  bend: number | null;
  bendSd: number | null;
  learning: boolean;
  why: string;
}
interface Prediction {
  _id: string;
  kind: string;
  key: string;
  label?: string;
  madeAt: string;
  dueAt: string;
  value: number;
  low: number;
  high: number;
  unit?: string;
  actual: number | null;
  inRange: boolean | null;
  live: boolean;
}
interface Brain {
  version: string;
  adsMode: "shadow" | "live";
  adsShadowSince: string | null;
  adsLiveSince: string | null;
  params: Record<string, number>;
  paramHistory: { at: string; changes: Record<string, { from: number; to: number }> }[];
  models: {
    ads?: { at: string; value: number; valueBasis: string; margin: number; languages: AdsLanguage[] };
    organic?: { at: string; learnedFrom: number; signups: number; picks: { day: number; language: string; idea: string; role: string; expected: number }[] };
    seo?: { at: string; conversion: number; imprPerDemand: number; top: { kind: string; query: string; expectedSignups: number; expectedClicks: number }[] };
  };
  accuracy: { ads: Accuracy; organic: Accuracy; seo: Accuracy };
  lastWeekly: { at: string; findings: { area: string; severity: string; text: string }[] } | null;
  architect: { lastAt?: string; nextAt?: string; summary?: string; title?: string | null } | null;
  versions: { version: string; title: string; at: string; verdict?: string; revertOf?: string | null }[];
  predictions: Prediction[];
}

const inr = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "–" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const pct = (n: number | null | undefined) => (n == null ? "–" : `${Math.round(n * 100)}%`);
const num = (n: number) => (Math.abs(n) >= 10 ? Math.round(n).toLocaleString("en-IN") : n.toFixed(1));
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ACTION: Record<AdsLanguage["action"], string> = { raise: "Raise", cut: "Lower", hold: "Hold", probe: "Test step" };
const PARAM_LABEL: Record<string, string> = {
  margin: "Share of a member's value the next member may cost",
  adsModelVar: "Extra spread on ad predictions",
  adsBetaPrior: "Diminishing-returns bend (1 = none)",
  seoImprPerDemand: "Impressions a month per search-suggestion point",
  seoConversion: "Sign-ups per blog click",
};

const AccuracyKpi = ({ label, a }: { label: string; a: Accuracy }) => (
  <Kpi
    label={label}
    value={a.n ? pct(a.coverage) : "–"}
    hint={a.n ? `inside the predicted range (aim ~80%) · typical miss ${pct(a.medianError)} · ${a.n} checked` : "No predictions checked yet"}
    tone={a.n >= 5 ? (a.coverage! >= 0.65 ? "good" : a.coverage! >= 0.45 ? "warn" : "bad") : undefined}
  />
);

/**
 * Ops → Brain: the learning system that runs ads budgets, organic post ideas
 * and SEO openings. What it believes, how right its predictions have been,
 * the numbers it tuned on its own, and the code versions it wrote.
 */
export const BrainView = () => {
  const { data, error, loading } = useOps<Brain>("/manage/ops/brain");
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (loading || !data) return <Skeleton className="h-64 rounded-2xl" />;
  const ads = data.models.ads;
  const organic = data.models.organic;
  const seo = data.models.seo;

  return (
    <div className="space-y-4">
      <Panel
        title={`The learning system · v${data.version}`}
        sub="Every decision is written down as a prediction, checked against what really happened, and used to re-tune itself. Nothing here needs you."
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <AccuracyKpi label="Ad budgets" a={data.accuracy.ads} />
          <AccuracyKpi label="Organic posts" a={data.accuracy.organic} />
          <AccuracyKpi label="SEO changes" a={data.accuracy.seo} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Ad budgets:{" "}
          {data.adsMode === "live" ? (
            <span className="font-medium text-success">set by the learning system{data.adsLiveSince ? ` since ${relative(data.adsLiveSince)}` : ""}</span>
          ) : (
            <span className="font-medium">learning in the background{data.adsShadowSince ? ` since ${relative(data.adsShadowSince)}` : ""}; it takes over by itself once its predictions prove honest (2+ weeks)</span>
          )}
          . One change per language a week at most, never while Meta is learning; the registration fee is never touched.
        </p>
      </Panel>

      <Panel title="Meta ads: what each language's next member costs" sub={ads ? `Planned ${relative(ads.at)}. A member is worth ${inr(ads.value)} (${ads.valueBasis}); the next one may cost up to ${pct(ads.margin)} of that.` : undefined}>
        {ads?.languages?.length ? (
          <div className="space-y-2">
            {ads.languages.map((l) => (
              <div key={l.name} className="rounded-xl border border-border px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold">{l.name}</p>
                  <p className={cn("text-xs font-semibold", l.action === "raise" && "text-success", l.action === "cut" && "text-destructive")}>
                    {ACTION[l.action]}
                    {l.action !== "hold" ? `: ${inr(l.budget)} → ${inr(l.to)}/day` : ` at ${inr(l.budget)}/day`}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Next member ~{inr(l.nextCost)} · best budget ~{inr(l.best)} ({pct(l.sure)} sure) · bend {l.bend?.toFixed(2) ?? "–"} ± {l.bendSd?.toFixed(2) ?? "–"}
                  {l.learning ? " · Meta is learning" : ""}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <Empty>Plans on the next Monday ads run.</Empty>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Organic: next week's ideas" sub={organic ? `From ${organic.learnedFrom} past posts (${organic.signups} sign-ups traced).` : undefined}>
          {organic?.picks?.length ? (
            <ul className="space-y-1 text-sm">
              {organic.picks.map((p) => (
                <li key={`${p.day}-${p.idea}`} className="flex justify-between gap-2">
                  <span>
                    {DAYS[p.day]} · {p.language} · {p.idea}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {p.role} · ~{p.expected.toFixed(1)} sign-ups
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Picks ideas on the next Thursday plan.</Empty>
          )}
        </Panel>
        <Panel title="SEO: best openings" sub={seo ? `${pct(seo.conversion)} of blog clicks sign up · ~${num(seo.imprPerDemand)} impressions a month per suggestion point (both learned).` : undefined}>
          {seo?.top?.length ? (
            <ul className="space-y-1 text-sm">
              {seo.top.slice(0, 8).map((c) => (
                <li key={c.query} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {c.kind === "new" ? "New" : "Rewrite"} · {c.query}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">~{c.expectedSignups.toFixed(2)}/month</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Scores openings on the next Monday SEO read.</Empty>
          )}
        </Panel>
      </div>

      <Panel title="What it found this week" sub={data.lastWeekly ? `Checked ${relative(data.lastWeekly.at)}.` : undefined}>
        {data.lastWeekly?.findings?.length ? (
          <ul className="space-y-1.5 text-sm">
            {data.lastWeekly.findings.map((f, i) => (
              <li key={i} className={cn(f.severity === "money" && "text-destructive")}>
                {f.text}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>First report on Monday.</Empty>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Numbers it tuned itself" sub="Bounded: it can move these only within safe limits.">
          <ul className="space-y-1 text-sm">
            {Object.entries(data.params).map(([k, v]) => (
              <li key={k} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{PARAM_LABEL[k] ?? k}</span>
                <span className="font-medium">{k === "seoConversion" ? pct(v) : num(v)}</span>
              </li>
            ))}
          </ul>
          {data.paramHistory.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Last change {relative(data.paramHistory[0].at)}: {Object.entries(data.paramHistory[0].changes).map(([k, c]) => `${PARAM_LABEL[k] ?? k} ${num(c.from)} → ${num(c.to)}`).join("; ")}
            </p>
          )}
        </Panel>
        <Panel title="Its own code" sub={data.architect?.nextAt ? `Next monthly self-review ${relative(data.architect.nextAt)}.` : "First self-review about 4 weeks after it started."}>
          {data.architect?.summary && <p className="mb-2 text-sm">{data.architect.summary}</p>}
          {data.versions.length ? (
            <ul className="space-y-1 text-sm">
              {data.versions.map((v) => (
                <li key={`${v.version}-${v.at}`}>
                  v{v.version} · {v.title} <span className="text-xs text-muted-foreground">({relative(v.at)}{v.verdict ? `, ${v.verdict}` : ""})</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No self-written changes yet.</Empty>
          )}
        </Panel>
      </div>

      <Panel title="Recent predictions" sub="Checked when due; misses re-tune the system.">
        {data.predictions.length ? (
          <div className="space-y-1">
            {data.predictions.slice(0, 15).map((p) => (
              <div key={p._id} className="flex flex-wrap justify-between gap-x-3 border-b border-border/60 py-1 text-xs last:border-0">
                <span className="min-w-0 flex-1 truncate">{p.label ?? `${p.kind} ${p.key}`}</span>
                <span className="text-muted-foreground">
                  {num(p.value)} ({num(p.low)}–{num(p.high)}) {p.unit}
                </span>
                <span className={cn("w-28 text-right", p.inRange === true && "text-success", p.inRange === false && "text-destructive")}>
                  {p.actual == null ? `due ${relative(p.dueAt)}` : `actual ${num(p.actual)}`}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Empty>The first predictions come with Monday's plans.</Empty>
        )}
      </Panel>

      <details className="group rounded-2xl border border-border bg-card p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-semibold">
          Rule engine (the old Algorithm page)
          <span className="block text-xs font-normal text-muted-foreground">
            The fixed rules that set ad budgets until the learning system takes over, and still run the brake and ad batches. Its monthly review tunes them.
          </span>
        </summary>
        <div className="mt-4">
          <AlgorithmView />
        </div>
      </details>
    </div>
  );
};
