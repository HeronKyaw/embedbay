import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LegacyMigrationScreen } from "@/components/onboarding/LegacyMigrationScreen";
import { readMigratedStorageItem } from "@/stores/useAppStore";
import {
  createDefaultMockState,
  resetAppStores,
  setupTauriMocks,
} from "./mockTauri";

describe("Legacy EmbedBay → Emvect Migration UI & localStorage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppStores();
  });

  it("renders confirmation summary, executes migration, and completes cleanly", async () => {
    const state = createDefaultMockState();
    setupTauriMocks(state);
    const onComplete = vi.fn();

    render(
      <LegacyMigrationScreen
        status={{
          pending: true,
          legacy_dir: "C:\\Users\\qa\\AppData\\Local\\com.embedbay.app",
          target_dir: "C:\\Users\\qa\\AppData\\Local\\com.emvect.app",
          instance_count: 3,
          engine_count: 2,
          remote_connection_count: 1,
          embedding_profile_count: 2,
        }}
        onComplete={onComplete}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /EmbedBay is now Emvect/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/com\.embedbay\.app/i)).toBeInTheDocument();
    expect(screen.getByText(/com\.emvect\.app/i)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /Migrate to Emvect/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Migration complete/i }),
      ).toBeInTheDocument();
    });
    expect(state.calls.some((c) => c.cmd === "run_legacy_migration")).toBe(
      true,
    );

    await user.click(
      screen.getByRole("button", { name: /Continue to Emvect/i }),
    );
    expect(onComplete).toHaveBeenCalledWith(true);
  });

  it("supports Start Fresh without deleting legacy folder", async () => {
    const state = createDefaultMockState();
    setupTauriMocks(state);
    const onComplete = vi.fn();

    render(
      <LegacyMigrationScreen
        status={{
          pending: true,
          legacy_dir: "C:\\Users\\qa\\AppData\\Local\\com.embedbay.app",
          target_dir: "C:\\Users\\qa\\AppData\\Local\\com.emvect.app",
          instance_count: 1,
          engine_count: 1,
          remote_connection_count: 0,
          embedding_profile_count: 0,
        }}
        onComplete={onComplete}
      />,
    );

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /Start Fresh \(Keep Old Folder\)/i }),
    );

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledWith(false);
    });
    expect(state.calls.some((c) => c.cmd === "skip_legacy_migration")).toBe(
      true,
    );
  });

  it("migrates legacy embedbay-* localStorage keys to emvect-* on read", () => {
    window.localStorage.setItem("embedbay-theme", "light");
    expect(readMigratedStorageItem("emvect-theme", "embedbay-theme")).toBe(
      "light",
    );
    expect(window.localStorage.getItem("emvect-theme")).toBe("light");
  });
});
