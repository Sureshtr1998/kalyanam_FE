import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Download, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmButton } from "./MemberSheet";
import { Stat } from "./StaffStats";
import api from "@/utils/api";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/errors";

interface Row {
  month: string;
  current: boolean;
  income: { registration: number; credits: number; astrology: number; partner: number; other: number };
  payments: number;
  refunds: number;
  rewards: number;
  costs: { razorpay: number; razorpayGst: number; ads: number; adsGst: number; commission: number; ai: number; other: number; otherGst: number };
  referred: number;
  otherItems: { label: string; amount: number }[];
}

interface Expense {
  _id: string;
  label: string;
  amount: number;
  gst: number;
  date: string;
  monthly: boolean;
  endedAt?: string;
}

interface PnlResponse {
  fy: number;
  currentFy: number;
  rows: Row[];
  sources: {
    razorpay: { status: "live" | "estimated"; error?: string };
    meta: { status: "live" | "not_configured" | "error"; error?: string };
    metaGstRate: number;
  };
  expenses: Expense[];
}

// GST registration is compulsory once a year's turnover from services passes ₹20 lakh
// (₹10 lakh in the special category states).
const GST_THRESHOLD = 2000000;
const GST_RATE = 0.18;

const rs = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(n));
const signed = (n: number) => `${n < 0 ? "−" : ""}${rs(Math.abs(n))}`;
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
const fyLabel = (fy: number) => `FY ${fy}–${String(fy + 1).slice(2)}`;

type Totals = ReturnType<typeof totalsOf>;
const totalsOf = (rows: Row[]) => {
  const t = {
    registration: 0, credits: 0, astrology: 0, partner: 0, otherIncome: 0, payments: 0, refunds: 0, rewards: 0,
    razorpay: 0, razorpayGst: 0, ads: 0, adsGst: 0, commission: 0, ai: 0, other: 0, otherGst: 0, referred: 0,
  };
  for (const r of rows) {
    t.registration += r.income.registration;
    t.credits += r.income.credits;
    t.astrology += r.income.astrology;
    t.partner += r.income.partner;
    t.otherIncome += r.income.other;
    t.payments += r.payments;
    t.refunds += r.refunds;
    t.rewards += r.rewards;
    t.referred += r.referred;
    for (const k of Object.keys(r.costs) as (keyof Row["costs"])[]) t[k] += r.costs[k];
  }
  const gross = t.registration + t.credits + t.astrology + t.partner + t.otherIncome;
  const net = gross - t.refunds - t.rewards;
  const costs = t.razorpay + t.razorpayGst + t.ads + t.adsGst + t.commission + t.ai + t.other;
  return { ...t, gross, net, costs, profit: net - costs };
};

const Line = ({ label, value, hint, minus, strong, className }: { label: ReactNode; value: number; hint?: ReactNode; minus?: boolean; strong?: boolean; className?: string }) => (
  <li className={cn("flex items-baseline justify-between gap-3 py-1 text-sm", strong && "border-t border-border pt-2 font-semibold", className)}>
    <span>
      {label}
      {hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span>}
    </span>
    <span className={cn("tabular-nums", minus && value > 0 && "text-muted-foreground")}>{minus && value > 0 ? `− ${rs(value)}` : rs(value)}</span>
  </li>
);

/** The statement for the chosen period: income, what comes off it, and every cost. */
const Statement = ({ t, metaGstRate }: { t: Totals; metaGstRate: number }) => (
  <div className="grid gap-4 md:grid-cols-2">
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-2 text-sm font-semibold">Income</p>
      <ul>
        <Line label="Registrations" value={t.registration} />
        <Line label="Interest credits" value={t.credits} />
        {t.astrology > 0 && <Line label="Astrology" value={t.astrology} />}
        <Line label="Partner fees" value={t.partner} />
        {t.otherIncome > 0 && <Line label="Other" value={t.otherIncome} />}
        <Line label="Money received" value={t.gross} hint={`${t.payments} payments`} strong />
        <Line label="Refunds" value={t.refunds} minus />
        <Line label="Refer & earn rewards" value={t.rewards} minus hint="paid back as refunds" />
        <Line label="Net income" value={t.net} strong />
      </ul>
    </div>
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-2 text-sm font-semibold">Costs</p>
      <ul>
        <Line label="Meta ads" value={t.ads} />
        <Line label="GST on Meta ads" value={t.adsGst} hint={`${Math.round(metaGstRate * 100)}% Meta bills on top`} />
        <Line label="Razorpay fees" value={t.razorpay} />
        <Line label="GST on Razorpay fees" value={t.razorpayGst} />
        <Line label="Partner commission" value={t.commission} hint={t.referred ? `${t.referred} referred members` : undefined} />
        <Line label="Agent AI (Claude)" value={t.ai} />
        <Line label="Other expenses" value={t.other} hint={t.otherGst ? `incl. ${rs(t.otherGst)} GST` : undefined} />
        <Line label="Total costs" value={t.costs} strong />
      </ul>
      <div className={cn("mt-3 flex items-baseline justify-between rounded-xl px-3 py-2 font-semibold", t.profit >= 0 ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}>
        <span>{t.profit >= 0 ? "Profit" : "Loss"}</span>
        <span className="font-display text-xl tabular-nums">{signed(t.profit)}</span>
      </div>
    </div>
  </div>
);

/** Turnover against the GST threshold, and what registering would change at today's prices. */
const GstReadiness = ({ year, fy, metaGstRate }: { year: Totals; fy: number; metaGstRate: number }) => {
  const turnover = year.net;
  const pct = Math.min(100, (turnover / GST_THRESHOLD) * 100);
  // Prices stay the same, so the GST comes out of what members already pay.
  const outputGst = (turnover * GST_RATE) / (1 + GST_RATE);
  const inputCredit = year.razorpayGst + year.adsGst + year.otherGst;
  const payable = Math.max(0, outputGst - inputCredit);
  // Credit beyond the GST collected isn't paid out; it waits in the ledger for later months.
  const usedCredit = Math.min(inputCredit, outputGst);
  const carried = inputCredit - usedCredit;
  const profitAfter = year.profit - outputGst + usedCredit;
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">GST readiness · {fyLabel(fy)}</p>
      <p className="text-xs text-muted-foreground">Proprietorship, not GST-registered: GST you pay to Meta, Razorpay and others is a cost today.</p>
      <div className="mt-3">
        <div className="flex justify-between text-xs">
          <span>Turnover so far {rs(turnover)}</span>
          <span className="text-muted-foreground">Registration needed at {rs(GST_THRESHOLD)}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full", pct >= 75 ? "bg-destructive" : pct >= 50 ? "bg-gold" : "bg-success")} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">{pct.toFixed(1)}% of the limit (₹10 lakh in special category states).</p>
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">If registered this year, at today's prices</p>
      <ul className="mt-1">
        <Line label="GST to collect" value={outputGst} hint={`${GST_RATE * 100}% inside what members pay`} />
        <Line label="Credit for GST you paid" value={inputCredit} minus hint={`Meta ${Math.round(metaGstRate * 100)}%, Razorpay, bills`} />
        <Line label="GST to pay the government" value={payable} strong />
        {carried > 0 && <Line label="Credit carried forward" value={carried} hint="used against future GST, not paid out" />}
        <Line label={profitAfter >= 0 ? "Profit after GST" : "Loss after GST"} value={Math.abs(profitAfter)} hint={`now ${signed(year.profit)}`} />
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">An estimate that assumes 18% and full input credit. Check the rate and credits with your CA before registering.</p>
    </div>
  );
};

/** Costs no API knows about: hosting, MSG91 top-ups, the domain, a designer. */
const Expenses = ({ expenses, onChanged }: { expenses: Expense[]; onChanged: () => void }) => {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [form, setForm] = useState({ label: "", amount: "", gst: "", date: today, monthly: false });
  const [busy, setBusy] = useState(false);

  const add = () => {
    setBusy(true);
    api
      .post("/manage/pnl/expenses", { ...form, date: `${form.date}T12:00:00+05:30` })
      .then(() => {
        toast.success("Expense added");
        setForm({ label: "", amount: "", gst: "", date: today, monthly: false });
        onChanged();
      })
      .catch((err) => toast.error("Couldn't add it", { description: errorMessage(err) }))
      .finally(() => setBusy(false));
  };
  const act = (p: Promise<unknown>, done: string) =>
    p.then(() => { toast.success(done); onChanged(); }).catch((err) => toast.error("Couldn't change it", { description: errorMessage(err) }));

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">Other expenses</p>
      <p className="mb-3 text-xs text-muted-foreground">Ads, Razorpay, commissions and AI are read automatically. Add the rest here (Vercel, MSG91, domain, ImageKit…).</p>
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="exp-label">For</Label>
          <Input id="exp-label" placeholder="Vercel Pro" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="exp-amount">Paid (₹, with GST)</Label>
          <Input id="exp-amount" type="number" min={0} inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="exp-gst">GST in it (₹)</Label>
          <Input id="exp-gst" type="number" min={0} inputMode="decimal" placeholder="0" value={form.gst} onChange={(e) => setForm({ ...form, gst: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="exp-date">{form.monthly ? "From" : "Date"}</Label>
          <Input id="exp-date" type="date" max={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </div>
        <Button disabled={busy || !form.label.trim() || !(Number(form.amount) > 0)} onClick={add}>
          <Plus /> Add
        </Button>
      </div>
      <label className="mt-2 flex w-fit items-center gap-2 text-sm">
        <Checkbox checked={form.monthly} onCheckedChange={(v) => setForm({ ...form, monthly: v === true })} />
        Every month
      </label>
      {expenses.length > 0 && (
        <ul className="mt-4 divide-y divide-border text-sm">
          {expenses.map((e) => (
            <li key={e._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="font-medium">{e.label}</span>
              {e.monthly && <Badge variant="outline">{e.endedAt ? `monthly · stopped ${monthLabel(e.endedAt.slice(0, 7))}` : "monthly"}</Badge>}
              <span className="text-xs text-muted-foreground">
                {e.monthly ? "from " : ""}
                {new Date(e.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                {e.gst ? ` · ${rs(e.gst)} GST` : ""}
              </span>
              <span className="ml-auto font-semibold tabular-nums">{rs(e.amount)}</span>
              {e.monthly && !e.endedAt && (
                <Button size="xs" variant="ghost" onClick={() => act(api.post(`/manage/pnl/expenses/${e._id}/stop`), "Stopped after this month")}>
                  Stop
                </Button>
              )}
              <ConfirmButton
                icon={<Trash2 />}
                label="Remove"
                destructive
                title={`Remove "${e.label}"?`}
                description={e.monthly ? "It comes off every month it was counted in. To keep past months, use Stop instead." : "It comes off the P&L."}
                confirm="Remove"
                onConfirm={() => act(api.delete(`/manage/pnl/expenses/${e._id}`), "Expense removed")}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const downloadCsv = (data: PnlResponse) => {
  const head = ["Month", "Registrations", "Interest credits", "Astrology", "Partner fees", "Other income", "Refunds", "Refer & earn rewards", "Net income", "Meta ads", "GST on Meta ads", "Razorpay fees", "GST on Razorpay fees", "Partner commission", "Agent AI", "Other expenses", "GST in other expenses", "Total costs", "Profit"];
  const line = (label: string, t: Totals) =>
    [label, t.registration, t.credits, t.astrology, t.partner, t.otherIncome, t.refunds, t.rewards, t.net, t.ads, t.adsGst, t.razorpay, t.razorpayGst, t.commission, t.ai, t.other, t.otherGst, t.costs, t.profit]
      .map((v) => (typeof v === "number" ? v.toFixed(2) : `"${v}"`))
      .join(",");
  const csv = [head.join(","), ...data.rows.map((r) => line(monthLabel(r.month), totalsOf([r]))), line(fyLabel(data.fy), totalsOf(data.rows))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `profit-and-loss-${data.fy}-${String(data.fy + 1).slice(2)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

/** Profit & loss over an Indian financial year, month by month (admin Business tab). */
export const ProfitLoss = () => {
  const [fy, setFy] = useState<number | null>(null);
  const [data, setData] = useState<PnlResponse | null>(null);
  const [period, setPeriod] = useState("year");
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<PnlResponse>("/manage/pnl", { params: fy ? { fy } : {} })
      .then((res) => setData(res.data))
      .catch((err) => toast.error("Couldn't load the P&L", { description: errorMessage(err) }))
      .finally(() => setLoading(false));
  }, [fy]);
  useEffect(() => load(), [load]);

  const year = useMemo(() => (data ? totalsOf(data.rows) : null), [data]);
  const shown = useMemo(() => {
    if (!data) return null;
    return period === "year" ? year : totalsOf(data.rows.filter((r) => r.month === period));
  }, [data, period, year]);

  if (!data || !year || !shown) return <Skeleton className="h-96 w-full rounded-2xl" />;

  const years = Array.from({ length: Math.max(1, data.currentFy - 2025 + 1) }, (_, i) => data.currentFy - i);
  const { razorpay, meta } = data.sources;
  const margin = shown.net > 0 ? Math.round((shown.profit / shown.net) * 100) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {years.length > 1 && (
          <Select value={String(data.fy)} onValueChange={(v) => { setFy(Number(v)); setPeriod("year"); }}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              {years.map((y) => <SelectItem key={y} value={String(y)}>{fyLabel(y)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="year">{years.length > 1 ? "Whole year" : `${fyLabel(data.fy)} (whole year)`}</SelectItem>
            {[...data.rows].reverse().map((r) => (
              <SelectItem key={r.month} value={r.month}>{monthLabel(r.month)}{r.current ? " (so far)" : ""}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" onClick={() => downloadCsv(data)}><Download /> CSV for your CA</Button>
          <Button size="icon-sm" variant="ghost" aria-label="Refresh" disabled={loading} onClick={load}><RefreshCw className={cn(loading && "animate-spin")} /></Button>
        </div>
      </div>

      {(razorpay.status !== "live" || meta.status !== "live") && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-xs">
          {razorpay.status !== "live" && <p>Razorpay fees are estimated at 2% + GST: Razorpay couldn't be read ({razorpay.error}).</p>}
          {meta.status === "not_configured" && <p>Meta ad spend is missing: the Meta ads token isn't set on the server.</p>}
          {meta.status === "error" && <p>Meta ad spend couldn't be read ({meta.error}), so ads show as ₹0.</p>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Net income" value={rs(shown.net)} hint={`${shown.payments} payments`} />
        <Stat label="Costs" value={rs(shown.costs)} hint={`${rs(shown.ads + shown.adsGst)} on ads`} />
        <Stat label={shown.profit >= 0 ? "Profit" : "Loss"} value={signed(shown.profit)} hint={margin == null ? undefined : margin >= 0 ? `${margin}% margin` : `costs are ${(shown.costs / shown.net).toFixed(1)}× income`} accent />
        <Stat label="Ad cost per ₹1 earned" value={shown.net > 0 ? `₹${((shown.ads + shown.adsGst) / shown.net).toFixed(2)}` : "–"} hint="ads with GST ÷ net income" />
      </div>

      <Statement t={shown} metaGstRate={data.sources.metaGstRate} />

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead className="text-right">Net income</TableHead>
              <TableHead className="text-right">Ads + GST</TableHead>
              <TableHead className="text-right">Other costs</TableHead>
              <TableHead className="text-right">Profit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...data.rows].reverse().map((r) => {
              const t = totalsOf([r]);
              return (
                <TableRow key={r.month} className={cn("cursor-pointer", period === r.month && "bg-muted")} onClick={() => setPeriod(period === r.month ? "year" : r.month)}>
                  <TableCell>{monthLabel(r.month)}{r.current && <span className="ml-1 text-xs text-muted-foreground">so far</span>}</TableCell>
                  <TableCell className="text-right tabular-nums">{rs(t.net)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rs(t.ads + t.adsGst)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rs(t.costs - t.ads - t.adsGst)}</TableCell>
                  <TableCell className={cn("text-right font-semibold tabular-nums", t.profit > 0 && "text-success", t.profit < 0 && "text-destructive")}>{signed(t.profit)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>{fyLabel(data.fy)}</TableCell>
              <TableCell className="text-right tabular-nums">{rs(year.net)}</TableCell>
              <TableCell className="text-right tabular-nums">{rs(year.ads + year.adsGst)}</TableCell>
              <TableCell className="text-right tabular-nums">{rs(year.costs - year.ads - year.adsGst)}</TableCell>
              <TableCell className={cn("text-right font-semibold tabular-nums", year.profit > 0 && "text-success", year.profit < 0 && "text-destructive")}>{signed(year.profit)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      <Expenses expenses={data.expenses} onChanged={load} />
      <GstReadiness year={year} fy={data.fy} metaGstRate={data.sources.metaGstRate} />
    </div>
  );
};
