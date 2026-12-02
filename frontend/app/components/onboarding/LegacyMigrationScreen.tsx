import * as React from "react";
import { listen } from "@tauri-apps/api/event";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  FolderSync,
  Globe,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { EmvectLogo } from "@/components/layout/EmvectLogo";
import { Button } from "@/components/ui/button";
import {
  isTauriRuntime,
  runLegacyMigration,
  skipLegacyMigration,
} from "@/ipc/system";
import type {
  LegacyMigrationStatus,
  MigrationProgressEvent,
  MigrationReport,
} from "@/types/system";

interface LegacyMigrationScreenProps {
  status: LegacyMigrationStatus;
  onComplete: (migrated: boolean) => void;
}

const DEFAULT_STEPS: Array<{ step: number; label: string }> = [
  { step: 1, label: "Moving local databases & engine binaries" },
  { step: 2, label: "Updating database & instance paths" },
  { step: 3, label: "Migrating saved API keys & credentials" },
  { step: 4, label: "Updating OS startup & app preferences" },
  { step: 5, label: "Finalizing & cleaning up legacy folder" },
];

type Phase = "confirm" | "migrating" | "complete" | "error";

export function LegacyMigrationScreen({
  status,
  onComplete,
}: LegacyMigrationScreenProps) {
  const [phase, setPhase] = React.useState<Phase>("confirm");
  const [stepStates, setStepStates] = React.useState<
    Record<number, MigrationProgressEvent | undefined>
  >({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [report, setReport] = React.useState<MigrationReport | null>(null);
  const [skipping, setSkipping] = React.useState(false);

  React.useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | undefined;

    void listen<MigrationProgressEvent>(
      "emvect://migration-progress",
      (event) => {
        if (!active) return;
        const payload = event.payload;
        setStepStates((prev) => ({ ...prev, [payload.step]: payload }));
      },
    )
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  const handleStartMigration = async () => {
    setErrorMessage(null);
    setStepStates({});
    setPhase("migrating");
    try {
      const result = await runLegacyMigration();
      setReport(result);
      setPhase("complete");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  };

  const handleStartFresh = async () => {
    setSkipping(true);
    setErrorMessage(null);
    try {
      await skipLegacyMigration();
      onComplete(false);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setSkipping(false);
    }
  };

  const completedSteps = DEFAULT_STEPS.filter(
    (s) => stepStates[s.step]?.status === "done",
  ).length;
  const progressPercent =
    phase === "complete"
      ? 100
      : Math.round((completedSteps / DEFAULT_STEPS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-6 py-10"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="emvect-migration-title"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border p-8 shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Header */}
        <div className="flex flex-col items-center text-center">
          <EmvectLogo size={56} className="mb-4" />
          <div
            className="mb-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent-primary)",
            }}
          >
            <FolderSync className="h-3.5 w-3.5" />
            EmbedBay → Emvect Upgrade
          </div>
          <h1
            id="emvect-migration-title"
            className="text-2xl font-semibold tracking-tight"
          >
            {phase === "confirm" && "EmbedBay is now Emvect"}
            {phase === "migrating" && "Migrating your data to Emvect..."}
            {phase === "complete" && "Migration complete"}
            {phase === "error" && "Migration paused"}
          </h1>
          <p
            className="mt-2 max-w-lg text-sm"
            style={{ color: "var(--text-secondary)" }}
          >
            {phase === "confirm" &&
              "We detected your existing EmbedBay data directory. Confirm below to move your local vector databases, installed engines, credentials, and settings into Emvect before opening the workspace."}
            {phase === "migrating" &&
              "Please keep Emvect open while we transfer your data and update configuration paths."}
            {phase === "complete" &&
              "All of your EmbedBay data has been migrated to Emvect. You're ready to pick up right where you left off."}
            {phase === "error" &&
              "No data was deleted. Close any running legacy database processes and retry the migration."}
          </p>
        </div>

        {/* Confirm Phase */}
        {phase === "confirm" && (
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  label: "Local Instances",
                  value: status.instance_count,
                  icon: Database,
                },
                {
                  label: "Installed Engines",
                  value: status.engine_count,
                  icon: Cpu,
                },
                {
                  label: "Remote Connections",
                  value: status.remote_connection_count,
                  icon: Globe,
                },
                {
                  label: "Embedding Profiles",
                  value: status.embedding_profile_count,
                  icon: Sparkles,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="rounded-xl border p-3.5 text-center"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <Icon
                      className="mx-auto mb-1.5 h-4 w-4"
                      style={{ color: "var(--accent-primary)" }}
                    />
                    <div className="text-xl font-semibold tabular-nums">
                      {item.value}
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {item.label}
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className="rounded-xl border p-4 text-xs"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="mb-1.5 font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Data Directory Transfer
              </div>
              <div className="flex flex-col gap-1.5 font-mono text-[11px] break-all">
                <div style={{ color: "var(--text-secondary)" }}>
                  From: {status.legacy_dir}
                </div>
                <div className="flex items-center gap-1.5 font-medium">
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--accent-primary)" }}
                  />
                  <span>To: {status.target_dir}</span>
                </div>
              </div>
              <p
                className="mt-2.5 text-[11px]"
                style={{ color: "var(--text-secondary)" }}
              >
                Files are moved in-place (no duplicate disk usage), OS keyring
                API keys and startup settings are carried over, and the empty
                legacy folder is removed once migration succeeds.
              </p>
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
                {errorMessage}
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant="ghost"
                onClick={handleStartFresh}
                disabled={skipping}
              >
                {skipping
                  ? "Initializing..."
                  : "Start Fresh (Keep Old Folder)"}
              </Button>
              <Button
                onClick={handleStartMigration}
                disabled={skipping}
                className="gap-2"
              >
                <FolderSync className="h-4 w-4" />
                Migrate to Emvect
              </Button>
            </div>
          </div>
        )}

        {/* Migrating / Complete / Error Progress View */}
        {phase !== "confirm" && (
          <div className="mt-6 space-y-5">
            {/* Progress Bar */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span style={{ color: "var(--text-secondary)" }}>
                  {phase === "complete"
                    ? "All steps completed"
                    : phase === "error"
                      ? "Stopped on error"
                      : `Step ${Math.min(completedSteps + 1, DEFAULT_STEPS.length)} of ${DEFAULT_STEPS.length}`}
                </span>
                <span className="font-mono tabular-nums">{progressPercent}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "var(--bg-elevated)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor:
                      phase === "error"
                        ? "#ef4444"
                        : "var(--accent-primary)",
                  }}
                />
              </div>
            </div>

            {/* Step Checklist */}
            <div className="space-y-2.5">
              {DEFAULT_STEPS.map(({ step, label }) => {
                const st = stepStates[step];
                const stepStatus: "pending" | "running" | "done" | "error" =
                  st?.status ?? (phase === "complete" ? "done" : "pending");
                return (
                  <div
                    key={step}
                    className="flex items-start gap-3 rounded-xl border px-4 py-3"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor:
                        stepStatus === "error"
                          ? "rgba(239, 68, 68, 0.45)"
                          : "var(--border-subtle)",
                    }}
                  >
                    <div className="mt-0.5 shrink-0">
                      {stepStatus === "done" && (
                        <CheckCircle2
                          className="h-4 w-4"
                          style={{ color: "var(--accent-primary)" }}
                        />
                      )}
                      {stepStatus === "running" && (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          style={{ color: "var(--accent-primary)" }}
                        />
                      )}
                      {stepStatus === "error" && (
                        <AlertTriangle className="h-4 w-4 text-red-400" />
                      )}
                      {stepStatus === "pending" && (
                        <div
                          className="h-4 w-4 rounded-full border"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">
                        {st?.label ?? label}
                      </div>
                      {st?.detail && (
                        <div
                          className="mt-0.5 text-xs break-words"
                          style={{
                            color:
                              stepStatus === "error"
                                ? "#f87171"
                                : "var(--text-secondary)",
                          }}
                        >
                          {st.detail}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {phase === "error" && errorMessage && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-400 break-words">
                {errorMessage}
              </div>
            )}

            {phase === "complete" && report && (
              <div
                className="rounded-xl border p-3.5 text-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Updated {report.rewritten_engines} engine path(s),{" "}
                {report.rewritten_instances} instance record(s), and migrated{" "}
                {report.migrated_secrets} saved credential(s).
                {report.legacy_dir_removed
                  ? " Cleaned up the legacy EmbedBay data directory."
                  : ""}
              </div>
            )}

            {phase === "error" && (
              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  variant="ghost"
                  onClick={handleStartFresh}
                  disabled={skipping}
                >
                  Start Fresh Instead
                </Button>
                <Button onClick={handleStartMigration} className="gap-2">
                  <RefreshCw className="h-4 w-4" />
                  Retry Migration
                </Button>
              </div>
            )}

            {phase === "complete" && (
              <div className="flex justify-end pt-1">
                <Button
                  onClick={() => onComplete(true)}
                  className="gap-2"
                >
                  Continue to Emvect
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
