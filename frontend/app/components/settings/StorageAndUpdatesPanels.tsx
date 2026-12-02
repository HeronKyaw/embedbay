import * as React from "react";
import { HardDrive, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getStorageUsage } from "@/ipc/engines";
import { formatBytes } from "@/lib/format";
import { useRuntimeStore } from "@/stores/useRuntimeStore";
import type { StorageUsageSummary } from "@/types/runtime";

export function UnusedEngineCleanupBanner() {
  const installedCount = useRuntimeStore((s) => s.installedEngines.length);
  const instancesCount = useRuntimeStore((s) => s.instances.length);
  const cleaningUnused = useRuntimeStore((s) => s.cleaningUnused);
  const uninstallingEngines = useRuntimeStore((s) => s.uninstallingEngines);
  const cleanupUnusedEnginesTracked = useRuntimeStore(
    (s) => s.cleanupUnusedEnginesTracked,
  );
  const [summary, setSummary] = React.useState<StorageUsageSummary | null>(null);
  const hasActiveUninstall = Object.keys(uninstallingEngines).length > 0;

  const loadUsage = React.useCallback(async () => {
    try {
      const next = await getStorageUsage();
      setSummary(next);
    } catch {
      // Non-fatal in catalog header
    }
  }, []);

  React.useEffect(() => {
    void loadUsage();
  }, [loadUsage, installedCount, instancesCount]);

  if (!summary || summary.stale_unused_engine_count === 0) {
    return null;
  }

  const handleCleanup = async () => {
    if (cleaningUnused || hasActiveUninstall) return;
    await cleanupUnusedEnginesTracked(summary.unused_grace_days);
    await loadUsage();
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-starting)]/40 bg-[var(--status-starting)]/10 px-4 py-3 text-xs">
      <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
        <HardDrive className="h-4 w-4 shrink-0 text-[var(--status-starting)]" />
        <span>
          <strong className="font-semibold">
            {summary.stale_unused_engine_count} unused engine version(s)
          </strong>{" "}
          haven&apos;t been used for {summary.unused_grace_days}+ days, occupying{" "}
          <span className="font-mono font-semibold">
            {formatBytes(summary.stale_unused_engine_bytes)}
          </span>
          .
        </span>
      </div>

      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={cleaningUnused || hasActiveUninstall}
        onClick={() => void handleCleanup()}
      >
        {cleaningUnused ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Trash2 className="h-3.5 w-3.5" />
        )}
        {cleaningUnused ? "Cleaning Up..." : "Clean Up Unused"}
      </Button>
    </div>
  );
}
