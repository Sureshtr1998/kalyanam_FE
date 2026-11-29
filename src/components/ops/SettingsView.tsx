import { useState } from "react";
import { Loader2, MessageCircle, Power, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Panel } from "./shared";
import { post, relative, type Overview } from "./opsUtils";

export const SettingsView = ({ overview, reload }: { overview: Overview; reload: () => void }) => {
  const auto = overview.automation;
  const [brief, setBrief] = useState(overview.brief);
  const [busy, setBusy] = useState<string | null>(null);
  const alerts = overview.alerts;
  const [whatsapp, setWhatsapp] = useState(alerts?.whatsapp ? alerts.whatsapp.replace(/^91/, "") : "");
  const savedWhatsapp = alerts?.whatsapp ? alerts.whatsapp.replace(/^91/, "") : "";

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      reload();
    } catch {
      /* toast shown */
    } finally {
      setBusy(null);
    }
  };


  return (
    <div className="space-y-4">
      <Panel
        title={
          <span className="flex items-center gap-2">
            <span className={cn("size-2.5 rounded-full", auto?.healthy ? "bg-success" : auto?.stalled || !auto?.ready ? "bg-destructive" : "bg-gold")} />
            The agent is {auto?.healthy ? "running" : auto?.stalled ? "not running" : auto?.ready ? "starting" : "off"}
          </span>
        }
        sub={
          !auto?.ready
            ? auto?.error || "Needs CRON_SECRET on the server"
            : auto?.stalled
              ? `Last checked ${auto.lastTickMinutes} min ago; it should check every 15 minutes. Press Run now.`
              : auto?.lastTickMinutes != null
                ? `Last checked ${auto.lastTickMinutes} min ago · it checks everything every 15 minutes`
                : "It checks everything every 15 minutes"
        }
        actions={
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act("start", () => post("/manage/ops/automation/start"))}>
            {busy === "start" ? <Loader2 className="animate-spin" /> : <Power />} Run now
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          It answers mail and comments, runs Meta ads, posts on Facebook and Instagram, writes blog posts and sends reminders by itself. If anything breaks, you get a WhatsApp.
        </p>
      </Panel>

      {alerts && (
        <Panel
          title={
            <span className="flex items-center gap-2">
              <MessageCircle className="size-4" />
              WhatsApp alerts: {alerts.whatsapp ? "on" : "off"}
            </span>
          }
          sub="Everything that needs you comes here: refunds a member insists on, partner mails, urgent mails, anything that breaks, and the Monday report."
        >
          <div className="space-y-2">
            <label className="block text-sm">
              <span className="font-medium">Your WhatsApp number</span>
              <span className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground">+91</span>
                <Input className="h-9 w-44" inputMode="numeric" placeholder="10-digit mobile" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                <Button size="sm" disabled={!!busy || whatsapp.trim() === savedWhatsapp} onClick={() => act("whatsapp", () => post("/manage/ops/config", { alerts: { whatsapp } }))}>
                  {busy === "whatsapp" ? <Loader2 className="animate-spin" /> : null} Save
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy || !alerts.whatsapp || !alerts.ready} onClick={() => act("whatsapp-test", () => post("/manage/ops/alerts/test", {}))}>
                  {busy === "whatsapp-test" ? <Loader2 className="animate-spin" /> : <Send />} Send test
                </Button>
              </span>
            </label>
            {alerts.lastError && (
              <p className="text-xs text-destructive">
                The last WhatsApp failed{alerts.lastErrorAt ? ` (${relative(alerts.lastErrorAt)})` : ""}: {alerts.lastError}. Alerts still go to your email.
              </p>
            )}
            {alerts.lastSentAt && !alerts.lastError && <p className="text-xs text-muted-foreground">Last message sent {relative(alerts.lastSentAt)}.</p>}
          </div>
        </Panel>
      )}

      {overview.reminders && (
        <Panel
          title="Reminders · last 24 hours"
          sub="People who left before paying, and members who haven't verified, get up to 3 friendly reminders (8 am – 9 pm)."
        >
          <div className="grid gap-2 text-sm sm:grid-cols-4">
            <p><b>{overview.reminders.unpaid}</b> to unpaid sign-ups</p>
            <p><b>{overview.reminders.verify}</b> to unverified members</p>
            <p><b>{overview.reminders.whatsapp}</b> also on WhatsApp</p>
            <p><b>{overview.reminders.paidAfter}</b> paid after a reminder</p>
          </div>
          {(overview.reminders.failed > 0 || overview.reminders.bounced > 0) && (
            <p className="mt-2 text-xs text-muted-foreground">
              {overview.reminders.failed} couldn't be sent{overview.reminders.lastError ? ` (last: ${overview.reminders.lastError})` : ""} · {overview.reminders.bounced} email address(es) bounced, so those members get no more email reminders.
            </p>
          )}
        </Panel>
      )}

      <details className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-semibold">
          Facts the agent may say
          <span className="block text-xs font-normal text-muted-foreground">The only facts it uses in replies, comments and posts. Change it only if something about the site changes (prices, offers, contact).</span>
        </summary>
        <Textarea rows={12} value={brief} onChange={(e) => setBrief(e.target.value)} className="mt-3 font-mono text-xs" />
        <Button size="sm" className="mt-2" disabled={!!busy} onClick={() => act("brief", () => post("/manage/ops/config", { brief }))}>Save</Button>
      </details>
    </div>
  );
};
