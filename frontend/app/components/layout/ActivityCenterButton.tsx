import * as React from "react";
import {
  Activity,
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RotateCw,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { useRuntimeStore } from "@/stores/useRuntimeStore";
import { useTransferStore } from "@/stores/useTransferStore";
import { useUpdaterStore } from "@/stores/useUpdaterStore";

type OpenPanel = "downloads" | "activity" | null;

export function ActivityCenterButton({
  onOpenActiveTransfer,
}: {
  onOpenActiveTransfer?: () => void;
}) {
  const openStoreEngine = useAppStore((s) => s.openStoreEngine);
  const openSettings = useAppStore((s) => s.openSettings);

  const catalog = useRuntimeStore((s) => s.catalog);
  const activeInstalls = useRuntimeStore((s) => s.activeInstalls);
  const uninstallingEngines = useRuntimeStore((s) => s.uninstallingEngines);
  const cleaningUnused = useRuntimeStore((s) => s.cleaningUnused);
  const pauseInstall = useRuntimeStore((s) => s.pauseInstall);
  const resumeInstall = useRuntimeStore((s) => s.resumeInstall);
  const cancelInstall = useRuntimeStore((s) => s.cancelInstall);

  const activeTransferJob = useTransferStore((s) => s.activeJob);
  const backgroundTasks = useTransferStore((s) => s.backgroundTasks);

  const appUpdate = useUpdaterStore((s) => s.availableUpdate);
  const appUpdatePhase = useUpdaterStore((s) => s.phase);
  const appUpdatePercent = useUpdaterStore((s) => s.downloadPercent);
  const appUpdateDownloadedBytes = useUpdaterStore((s) => s.downloadedBytes);
  const appUpdateTotalBytes = useUpdaterStore((s) => s.totalBytes);
  const installDownloadedUpdate = useUpdaterStore(
    (s) => s.installDownloadedUpdate,
  );

  const [openPanel, setOpenPanel] = React.useState<OpenPanel>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const activeInstallList = React.useMemo(
    () => Object.values(activeInstalls),
    [activeInstalls],
  );
  const uninstallingList = React.useMemo(
    () => Object.values(uninstallingEngines),
    [uninstallingEngines],
  );

  const hasAppUpdateDownload = Boolean(
    appUpdate &&
      (appUpdatePhase === "downloading" ||
        appUpdatePhase === "ready" ||
        appUpdatePhase === "installing"),
  );

  const showGenericCleanup = cleaningUnused && uninstallingList.length === 0;
  const downloadsCount =
    activeInstallList.length + (hasAppUpdateDownload ? 1 : 0);
  const activitiesCount =
    uninstallingList.length +
    (showGenericCleanup ? 1 : 0) +
    backgroundTasks.length +
    (activeTransferJob ? 1 : 0);

  const hasDownloads = downloadsCount > 0;
  const hasActivities = activitiesCount > 0;

  React.useEffect(() => {
    if (!openPanel) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpenPanel(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenPanel(null);
      }
    };

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openPanel]);

  return (
    <div
      ref={containerRef}
      className="relative flex h-full items-center gap-1 pr-1.5"
    >
      {/* Downloads Icon Button */}
      <button
        type="button"
        onClick={() =>
          setOpenPanel((prev) => (prev === "downloads" ? null : "downloads"))
        }
        aria-expanded={openPanel === "downloads"}
        aria-label="Downloads"
        data-active={hasDownloads ? "true" : "false"}
        title={hasDownloads ? `Downloads (${downloadsCount})` : "Downloads (Idle)"}
        className={cn(
          "relative inline-flex h-6 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer",
          !hasDownloads
            ? openPanel === "downloads"
              ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            : openPanel === "downloads"
              ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]"
              : "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20",
        )}
      >
        <Download className="h-3.5 w-3.5" />
        {hasDownloads && (
          <span className="absolute -top-1 -right-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 font-mono text-[9px] font-bold leading-none tabular-nums text-slate-950">
            {downloadsCount}
          </span>
        )}
      </button>

      {/* Background Activity Icon Button */}
      <button
        type="button"
        onClick={() =>
          setOpenPanel((prev) => (prev === "activity" ? null : "activity"))
        }
        aria-expanded={openPanel === "activity"}
        aria-label="Background Activity"
        data-active={hasActivities ? "true" : "false"}
        title={
          hasActivities
            ? `Background Activity (${activitiesCount})`
            : "Background Activity (Idle)"
        }
        className={cn(
          "relative inline-flex h-6 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer",
          !hasActivities
            ? openPanel === "activity"
              ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            : openPanel === "activity"
              ? "border-[var(--accent-ai)] bg-[var(--accent-ai)]/20 text-[var(--accent-ai)]"
              : "border-[var(--accent-ai)]/40 bg-[var(--accent-ai)]/10 text-[var(--accent-ai)] hover:bg-[var(--accent-ai)]/20",
        )}
      >
        <Activity className="h-3.5 w-3.5" />
        {hasActivities && (
          <span className="absolute -top-1 -right-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--accent-ai)] px-1 font-mono text-[9px] font-bold leading-none tabular-nums text-white">
            {activitiesCount}
          </span>
        )}
      </button>

      {/* Downloads Popover */}
      {openPanel === "downloads" && (
        <div
          role="dialog"
          aria-label="Downloads"
          className="absolute right-1.5 top-full z-50 mt-1.5 w-[360px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 shadow-2xl select-text"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Downloads{hasDownloads ? ` (${downloadsCount})` : ""}
            </span>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Close downloads"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {!hasDownloads ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-center">
              <Download className="mb-2 h-5 w-5 text-[var(--text-muted)]" />
              <div className="text-xs font-medium text-[var(--text-primary)]">
                No active downloads
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Engine binary downloads and EmbedBay app updates will appear here.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto">
              {/* App Update Download */}
              {hasAppUpdateDownload && appUpdate && (
                <div className="space-y-1.5 rounded-lg border border-[var(--status-running)]/30 bg-[var(--bg-surface)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenPanel(null);
                        openSettings("about");
                      }}
                      className="min-w-0 truncate text-left text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                    >
                      EmbedBay v{appUpdate.version} (App Update)
                    </button>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--status-running)]">
                      {appUpdatePhase === "ready"
                        ? "Ready"
                        : appUpdatePhase === "installing"
                          ? "Installing..."
                          : `${Math.round(appUpdatePercent ?? 0)}%`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className={cn(
                        "h-full transition-all duration-150",
                        appUpdatePhase === "ready"
                          ? "bg-[var(--status-running)]"
                          : "bg-[var(--accent-primary)]",
                      )}
                      style={{
                        width: `${Math.min(100, Math.max(4, appUpdatePhase === "ready" ? 100 : (appUpdatePercent ?? 10)))}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                      {appUpdatePhase === "ready"
                        ? "Downloaded & verified"
                        : appUpdateTotalBytes > 0
                          ? `${formatBytes(appUpdateDownloadedBytes)} / ${formatBytes(appUpdateTotalBytes)}`
                          : "Downloading signed installer..."}
                    </span>
                    {appUpdatePhase === "ready" && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => {
                          setOpenPanel(null);
                          void installDownloadedUpdate();
                        }}
                      >
                        <RotateCw className="h-2.5 w-2.5" />
                        Install & Restart
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Engine Downloads */}
              {activeInstallList.map((dl) => {
                const displayName =
                  catalog.find((c) => c.engine_type === dl.engine_type)
                    ?.display_name ?? dl.engine_type;
                const isPaused = dl.stage === "paused";
                const canPauseResume =
                  dl.stage === "downloading" || dl.stage === "paused";
                const canCancel =
                  dl.stage === "downloading" || dl.stage === "paused";
                return (
                  <div
                    key={`${dl.engine_type}-${dl.version}`}
                    className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenPanel(null);
                          openStoreEngine(dl.engine_type);
                        }}
                        className="min-w-0 truncate text-left text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                      >
                        {displayName} v{dl.version}
                      </button>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--accent-primary)]">
                        {isPaused ? "Paused" : `${Math.round(dl.percent)}%`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                      <div
                        className={cn(
                          "h-full transition-all duration-150",
                          isPaused
                            ? "bg-[var(--status-starting)]"
                            : "bg-[var(--accent-primary)]",
                        )}
                        style={{
                          width: `${Math.min(100, Math.max(2, dl.percent))}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                        {dl.total_bytes > 0
                          ? `${formatBytes(dl.downloaded_bytes)} / ${formatBytes(dl.total_bytes)}`
                          : dl.message}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {canPauseResume && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() =>
                              void (isPaused
                                ? resumeInstall(dl.engine_type, dl.version)
                                : pauseInstall(dl.engine_type, dl.version))
                            }
                          >
                            {isPaused ? (
                              <>
                                <Play className="h-2.5 w-2.5" />
                                Resume
                              </>
                            ) : (
                              <>
                                <Pause className="h-2.5 w-2.5" />
                                Pause
                              </>
                            )}
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-6 px-2 text-[10px] text-[var(--status-error)]"
                            onClick={() =>
                              void cancelInstall(dl.engine_type, dl.version)
                            }
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            Stop
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Background Activity Popover */}
      {openPanel === "activity" && (
        <div
          role="dialog"
          aria-label="Background Activity"
          className="absolute right-1.5 top-full z-50 mt-1.5 w-[360px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 shadow-2xl select-text"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Background Activity{hasActivities ? ` (${activitiesCount})` : ""}
            </span>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Close background activity"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {!hasActivities ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-center">
              <Activity className="mb-2 h-5 w-5 text-[var(--text-muted)]" />
              <div className="text-xs font-medium text-[var(--text-primary)]">
                No active background activity
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Document ingestion, imports, exports, uninstalls, backups, and migrations will appear here.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto">
              {/* Active Transfer / Document Ingestion */}
              {activeTransferJob && (
                <div className="space-y-1.5 rounded-lg border border-[var(--accent-ai)]/35 bg-[var(--bg-surface)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--accent-ai)]" />
                      <span className="truncate">
                        {activeTransferJob.kind === "documents"
                          ? "Ingesting"
                          : activeTransferJob.kind === "import"
                            ? "Importing"
                            : "Exporting"}{" "}
                        {activeTransferJob.collection}
                      </span>
                    </span>
                    {activeTransferJob.progress &&
                      activeTransferJob.progress.total > 0 && (
                        <span className="shrink-0 font-mono text-[10px] text-[var(--accent-ai)]">
                          {activeTransferJob.progress.processed}/
                          {activeTransferJob.progress.total} (
                          {Math.round(
                            (activeTransferJob.progress.processed /
                              activeTransferJob.progress.total) *
                              100,
                          )}
                          %)
                        </span>
                      )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className={cn(
                        "h-full rounded-full bg-[var(--accent-ai)] transition-all duration-150",
                        (!activeTransferJob.progress ||
                          activeTransferJob.progress.total <= 0) &&
                          "w-1/3 animate-pulse",
                      )}
                      style={
                        activeTransferJob.progress &&
                        activeTransferJob.progress.total > 0
                          ? {
                              width: `${Math.min(
                                100,
                                Math.max(
                                  4,
                                  (activeTransferJob.progress.processed /
                                    activeTransferJob.progress.total) *
                                    100,
                                ),
                              )}%`,
                            }
                          : undefined
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-[var(--text-muted)]">
                      {activeTransferJob.progress?.message || "Processing..."}
                    </span>
                    {onOpenActiveTransfer && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 shrink-0 px-2 text-[10px]"
                        onClick={() => {
                          setOpenPanel(null);
                          onOpenActiveTransfer();
                        }}
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        Open Dialog
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Active Engine Cleanup (while scanning unused binaries) */}
              {showGenericCleanup && (
                <div className="space-y-1.5 rounded-lg border border-[var(--status-error)]/35 bg-[var(--bg-surface)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Trash2 className="h-3 w-3 shrink-0 text-[var(--status-error)]" />
                      <span className="truncate">
                        Cleaning up unused engines
                      </span>
                    </span>
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--status-error)]" />
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--status-error)]" />
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    Removing unused engine binaries from disk...
                  </div>
                </div>
              )}

              {/* Active Engine Uninstalls */}
              {uninstallingList.map((u) => (
                <div
                  key={u.installedId}
                  className="space-y-1.5 rounded-lg border border-[var(--status-error)]/35 bg-[var(--bg-surface)] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Trash2 className="h-3 w-3 shrink-0 text-[var(--status-error)]" />
                      <span className="truncate">
                        Uninstalling {u.displayName} v{u.version}
                      </span>
                    </span>
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--status-error)]" />
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--status-error)]" />
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    Removing engine binaries from disk...
                  </div>
                </div>
              ))}

              {/* Other Background Tasks (Backup, Restore, Migration) */}
              {backgroundTasks.map((task) => (
                <div
                  key={task.id}
                  className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--accent-secondary)]" />
                      <span className="truncate">{task.title}</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent-secondary)]" />
                  </div>
                  {task.detail && (
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      {task.detail}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
