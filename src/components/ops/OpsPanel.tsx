import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ErrorNote } from "./shared";
import { useOps, type Overview } from "./opsUtils";
import { HomeView } from "./HomeView";

/**
 * The agent's one page, shown as "Agent" in the admin panel (owner, 29 Nov
 * 2026: everything the agent does in one place, with little detail). Ads,
 * Inbox, Organic, SEO, Tools, Developer, Settings and Today were folded into
 * it: tap anything on the calendar to see how it will look.
 */
export const OpsPanel = () => {
  const { data, error, loading, reload } = useOps<Overview>("/manage/ops/overview");

  // Keep it fresh while the tab is open.
  useEffect(() => {
    const id = window.setInterval(() => document.visibilityState === "visible" && reload(), 120000);
    return () => window.clearInterval(id);
  }, [reload]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold">Agent</h2>
          <p className="text-xs text-muted-foreground">Everything it does for you: ads, posts, blog, replies and reminders.</p>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label="Refresh" onClick={reload}>
          <RefreshCw className={cn(loading && "animate-spin")} />
        </Button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!data && !error && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      )}
      {data && <HomeView overview={data} reload={reload} />}
    </div>
  );
};

export default OpsPanel;
