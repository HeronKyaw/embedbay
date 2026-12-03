import * as React from "react";
import { AlertTriangle, FlaskConical, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export const PRERELEASE_TNC_VERSION = "1.0";

export interface PrereleaseTncModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: (tncVersion: string) => Promise<void> | void;
  busy?: boolean;
  readOnly?: boolean;
  appName?: string;
}

export function PrereleaseTncModal({
  open,
  onOpenChange,
  onAccept,
  busy = false,
  readOnly = false,
  appName = "EmbedBay",
}: PrereleaseTncModalProps) {
  const [agreed, setAgreed] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setAgreed(false);
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      title="Pre-release Program Terms & Conditions"
      description={
        readOnly
          ? `Review the terms for receiving early ${appName} pre-release builds.`
          : `Please review and accept these terms before enabling pre-release updates for ${appName}.`
      }
      icon={<FlaskConical className="h-4 w-4 text-[var(--status-starting)]" />}
      maxWidthClass="w-[560px]"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-starting)]/30 bg-[var(--status-starting)]/10 p-3 text-xs text-[var(--text-primary)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-starting)]" />
          <p className="leading-relaxed text-[var(--text-secondary)]">
            Pre-release builds (<code className="font-mono text-[11px]">-alpha</code>,{" "}
            <code className="font-mono text-[11px]">-beta</code>,{" "}
            <code className="font-mono text-[11px]">-rc</code>) let you preview
            upcoming features early, but may contain bugs or breaking changes.
          </p>
        </div>

        <div className="max-h-60 space-y-3 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          <section className="space-y-1">
            <h4 className="font-semibold text-[var(--text-primary)]">
              1. Experimental Software
            </h4>
            <p>
              Pre-release builds are work-in-progress snapshots intended for early
              testing and feedback. Features, layouts, and database engine
              integrations may change or be less stable than Stable releases.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[var(--text-primary)]">
              2. Local Data &amp; Backups
            </h4>
            <p>
              Upgrades are designed to preserve your local vector databases and OS
              keyring credentials. However, pre-release schema or engine
              configuration updates may occasionally require manual recovery. You
              are responsible for backing up important vector instances before
              upgrading.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[var(--text-primary)]">
              3. Opting Out &amp; No Automatic Downgrade
            </h4>
            <p>
              You may turn off Pre-release Updates at any time in Settings →
              About. To protect SQLite database integrity, in-app downgrades are
              not performed automatically; you will rejoin the Stable channel on
              the next Stable release with a higher version number.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[var(--text-primary)]">
              4. Cryptographic Verification
            </h4>
            <p>
              All pre-release updates are delivered over HTTPS from GitHub
              Releases and verified using the same Ed25519 signing key as Stable
              builds.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[var(--text-primary)]">
              5. As-Is &amp; Feedback
            </h4>
            <p>
              Pre-release builds are provided &ldquo;as is&rdquo; without
              warranty of any kind. If you encounter issues, please report them on
              GitHub Issues to help stabilize the upcoming release.
            </p>
          </section>
        </div>

        {!readOnly && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] select-none">
            <input
              type="checkbox"
              checked={agreed}
              disabled={busy}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent-primary)] cursor-pointer"
            />
            <span className="leading-snug">
              I have read and agree to the Pre-release Terms &amp; Conditions
              (v{PRERELEASE_TNC_VERSION}).
            </span>
          </label>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
            Ed25519-verified GitHub Releases
          </span>

          <div className="flex items-center gap-2">
            {readOnly ? (
              <Button
                type="button"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!agreed || busy}
                  onClick={() => void onAccept(PRERELEASE_TNC_VERSION)}
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Enable Pre-release Updates
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
