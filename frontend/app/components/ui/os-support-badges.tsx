import * as React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type OsKey = "windows" | "macos" | "linux";

export interface OsSupportEntry {
  os: OsKey;
  label: string;
  arches: string[];
  targets: string[];
  universal: boolean;
}

const OS_META: Record<OsKey, { label: string; order: number }> = {
  windows: { label: "Windows", order: 0 },
  macos: { label: "macOS", order: 1 },
  linux: { label: "Linux", order: 2 },
};

function normalizeOsKey(raw?: string | null): OsKey | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (lower === "windows" || lower.includes("win")) return "windows";
  if (lower === "macos" || lower === "darwin" || lower.includes("mac")) {
    return "macos";
  }
  if (lower === "linux") return "linux";
  return null;
}

function archLabelForTarget(os: OsKey, target: string): string {
  const lower = target.toLowerCase();
  if (lower.startsWith("aarch64") || lower.startsWith("arm64")) {
    return os === "macos" ? "Apple Silicon" : "ARM64";
  }
  if (lower.startsWith("x86_64") || lower.startsWith("amd64")) {
    return os === "macos" ? "Intel" : "x64";
  }
  return target;
}

export function parseOsSupport(
  supportedTargets?: string[],
  supportedPlatforms?: string[],
): OsSupportEntry[] {
  const targets = supportedTargets?.filter(Boolean) ?? [];
  const platforms = supportedPlatforms?.filter(Boolean) ?? [];

  if (targets.some((t) => t.toLowerCase() === "universal")) {
    return (["windows", "macos", "linux"] as OsKey[]).map((os) => ({
      os,
      label: OS_META[os].label,
      arches: ["All architectures"],
      targets: ["universal"],
      universal: true,
    }));
  }

  const byOs = new Map<
    OsKey,
    { arches: Set<string>; targets: Set<string> }
  >();

  for (const target of targets) {
    const lower = target.toLowerCase();
    let os: OsKey | null = null;
    if (lower.includes("windows")) os = "windows";
    else if (lower.includes("apple-darwin") || lower.includes("darwin")) {
      os = "macos";
    } else if (lower.includes("linux")) os = "linux";

    if (!os) continue;
    let bucket = byOs.get(os);
    if (!bucket) {
      bucket = { arches: new Set<string>(), targets: new Set<string>() };
      byOs.set(os, bucket);
    }
    bucket.arches.add(archLabelForTarget(os, target));
    bucket.targets.add(target);
  }

  if (byOs.size === 0 && platforms.length > 0) {
    for (const p of platforms) {
      const os = normalizeOsKey(p);
      if (!os) continue;
      if (!byOs.has(os)) {
        byOs.set(os, { arches: new Set<string>(), targets: new Set<string>() });
      }
    }
  }

  const archOrder = (os: OsKey, a: string, b: string): number => {
    if (os === "macos") {
      const rank = (x: string) =>
        x === "Apple Silicon" ? 0 : x === "Intel" ? 1 : 2;
      return rank(a) - rank(b) || a.localeCompare(b);
    }
    const rank = (x: string) => (x === "x64" ? 0 : x === "ARM64" ? 1 : 2);
    return rank(a) - rank(b) || a.localeCompare(b);
  };

  return Array.from(byOs.entries())
    .sort(([a], [b]) => OS_META[a].order - OS_META[b].order)
    .map(([os, data]) => ({
      os,
      label: OS_META[os].label,
      arches: Array.from(data.arches).sort((a, b) => archOrder(os, a, b)),
      targets: Array.from(data.targets).sort(),
      universal: false,
    }));
}

function OsGlyph({ os, className }: { os: OsKey; className?: string }) {
  switch (os) {
    case "windows":
      return (
        <svg
          viewBox="0 0 16 16"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M1.5 2.85L7.25 2.05V7.5H1.5V2.85ZM8.25 1.9L14.5 1V7.5H8.25V1.9ZM1.5 8.5H7.25V13.95L1.5 13.15V8.5ZM8.25 8.5H14.5V15L8.25 14.1V8.5Z" />
        </svg>
      );
    case "macos":
      return (
        <svg
          viewBox="0 0 16 16"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M11.18 8.33c-.02-1.56 1.28-2.32 1.34-2.36-.73-1.07-1.87-1.21-2.27-1.23-.96-.1-1.89.57-2.38.57-.49 0-1.25-.56-2.06-.54-1.06.02-2.04.62-2.58 1.56-1.11 1.92-.28 4.76.79 6.32.52.76 1.15 1.62 1.98 1.59.79-.03 1.1-.51 2.06-.51.96 0 1.24.51 2.07.49.86-.01 1.4-.77 1.92-1.54.61-.88.86-1.74.87-1.78-.02-.01-1.72-.66-1.74-2.57zM9.64 3.69c.44-.53.73-1.27.65-2.01-.63.03-1.4.42-1.85.95-.4.46-.75 1.21-.66 1.93.7.05 1.42-.35 1.86-.87z" />
        </svg>
      );
    case "linux":
      return (
        <svg
          viewBox="0 0 16 16"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M8 1.2c-1.75 0-2.9 1.28-2.9 3.05 0 .72.16 1.4.35 1.96-.82.95-1.65 2.28-1.85 3.68-.13.92.22 1.75.78 2.22-.38.28-.68.72-.68 1.22 0 .64.56 1.07 1.34 1.07.74 0 1.27-.27 1.62-.62.42.14.87.22 1.34.22.47 0 .92-.08 1.34-.22.35.35.88.62 1.62.62.78 0 1.34-.43 1.34-1.07 0-.5-.3-.94-.68-1.22.56-.47.91-1.3.78-2.22-.2-1.4-1.03-2.73-1.85-3.68.19-.56.35-1.24.35-1.96C10.9 2.48 9.75 1.2 8 1.2zm-1.1 2.75a.55.55 0 1 1 0 1.1.55.55 0 0 1 0-1.1zm2.2 0a.55.55 0 1 1 0 1.1.55.55 0 0 1 0-1.1zM8 5.25c.6 0 1.08.34 1.08.66 0 .3-.56.66-1.08.66s-1.08-.36-1.08-.66c0-.32.48-.66 1.08-.66zm0 2.05c1.18 0 2.15 1.34 2.15 3.05 0 1.45-.88 2.45-2.15 2.45s-2.15-1-2.15-2.45c0-1.71.97-3.05 2.15-3.05z" />
        </svg>
      );
  }
}

export interface OsSupportBadgesProps {
  supportedPlatforms?: string[];
  supportedTargets?: string[];
  supportedOnCurrentPlatform?: boolean;
  currentOs?: string | null;
  currentTargetTriple?: string | null;
  variant?: "compact" | "detailed";
  className?: string;
}

export function OsSupportBadges({
  supportedPlatforms,
  supportedTargets,
  supportedOnCurrentPlatform,
  currentOs,
  currentTargetTriple,
  variant = "compact",
  className,
}: OsSupportBadgesProps) {
  const entries = React.useMemo(
    () => parseOsSupport(supportedTargets, supportedPlatforms),
    [supportedTargets, supportedPlatforms],
  );

  if (entries.length === 0) return null;

  const activeOs = normalizeOsKey(currentOs);
  const isUniversal = entries.every((e) => e.universal);

  const summaryText = entries
    .map((e) =>
      e.arches.length > 0 && !e.universal
        ? `${e.label} (${e.arches.join(", ")})`
        : e.label,
    )
    .join(", ");

  const ariaLabel = isUniversal
    ? "Supported OS: Windows, macOS, Linux (Universal)"
    : `Supported OS: ${summaryText}`;

  const tooltipBody = (
    <div className="space-y-1 text-left">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {isUniversal ? "Built-in · All platforms" : "Local runtime support"}
      </div>
      <div className="space-y-0.5">
        {entries.map((entry) => (
          <div
            key={entry.os}
            className="flex items-center justify-between gap-3 text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <OsGlyph
                os={entry.os}
                className="h-3 w-3 shrink-0 text-[var(--text-secondary)]"
              />
              {entry.label}
            </span>
            {entry.arches.length > 0 && (
              <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                {entry.arches.join(", ")}
              </span>
            )}
          </div>
        ))}
      </div>
      {supportedOnCurrentPlatform === false && currentTargetTriple && (
        <div className="border-t border-[var(--border-subtle)] pt-1 font-mono text-[10px] text-[var(--status-starting)]">
          Not available for {currentTargetTriple}
        </div>
      )}
    </div>
  );

  if (variant === "detailed") {
    return (
      <div
        className={cn("flex flex-wrap items-center gap-1.5", className)}
        aria-label={ariaLabel}
      >
        <span className="font-mono text-xs text-[var(--text-muted)]">
          Platforms:
        </span>
        {entries.map((entry) => {
          const isCurrent =
            activeOs === entry.os && supportedOnCurrentPlatform !== false;
          const archText =
            !entry.universal && entry.arches.length > 0
              ? entry.arches.join(", ")
              : null;

          return (
            <Tooltip key={entry.os}>
              <TooltipTrigger>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
                    isCurrent
                      ? "border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]",
                  )}
                >
                  <OsGlyph
                    os={entry.os}
                    className={cn(
                      "h-3 w-3 shrink-0",
                      isCurrent
                        ? "text-[var(--accent-primary)]"
                        : "text-[var(--text-muted)]",
                    )}
                  />
                  <span>{entry.label}</span>
                  {archText && (
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {archText}
                    </span>
                  )}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" align="start">
                <span className="font-mono text-[10px]">
                  {entry.universal
                    ? "Universal built-in runtime (all architectures)"
                    : entry.targets.length > 0
                      ? entry.targets.join(" · ")
                      : entry.label}
                </span>
              </TooltipContent>
            </Tooltip>
          );
        })}
        {isUniversal && (
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            (Universal)
          </span>
        )}
      </div>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[var(--text-secondary)]",
          className,
        )}
      >
        {entries.map((entry) => {
          const isCurrent =
            activeOs === entry.os && supportedOnCurrentPlatform !== false;
          return (
            <span
              key={entry.os}
              data-os={entry.os}
              className={cn(
                "inline-flex items-center",
                isCurrent
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]",
              )}
            >
              <OsGlyph os={entry.os} className="h-3 w-3" />
            </span>
          );
        })}
      </TooltipTrigger>
      <TooltipContent side="top" align="start" className="px-3 py-2">
        {tooltipBody}
      </TooltipContent>
    </Tooltip>
  );
}
