import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { isTauriRuntime } from "@/ipc/system";
import type { TransferProgressEvent } from "@/ipc/transfer";
import type { ConnectionTarget } from "@/types/explorer";

export type TransferJobKind = "documents" | "import" | "export";

export type BackgroundTaskKind = "backup" | "restore" | "migration";

export interface BackgroundTask {
  id: string;
  kind: BackgroundTaskKind;
  title: string;
  detail?: string;
  startedAt: number;
}

export interface ActiveTransferJob {
  id: string;
  kind: TransferJobKind;
  connectionKey: string | null;
  target: ConnectionTarget | null;
  collection: string;
  readOnly: boolean;
  progress: TransferProgressEvent | null;
  startedAt: number;
}

interface TransferState {
  activeJob: ActiveTransferJob | null;
  backgroundTasks: BackgroundTask[];
  startJob: (
    job: Omit<ActiveTransferJob, "id" | "progress" | "startedAt">,
  ) => string;
  updateProgress: (event: TransferProgressEvent) => void;
  clearJob: (jobId?: string) => void;
  startBackgroundTask: (
    task: Omit<BackgroundTask, "id" | "startedAt">,
  ) => string;
  finishBackgroundTask: (taskId: string) => void;
}

export const useTransferStore = create<TransferState>((set) => ({
  activeJob: null,
  backgroundTasks: [],

  startJob: (job) => {
    const id = `transfer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set({
      activeJob: {
        ...job,
        id,
        progress: null,
        startedAt: Date.now(),
      },
    });
    return id;
  },

  updateProgress: (event) =>
    set((state) => {
      if (!state.activeJob) return state;
      return {
        activeJob: {
          ...state.activeJob,
          progress: event,
        },
      };
    }),

  clearJob: (jobId) =>
    set((state) => {
      if (!state.activeJob) return state;
      if (jobId && state.activeJob.id !== jobId) return state;
      return { activeJob: null };
    }),

  startBackgroundTask: (task) => {
    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      backgroundTasks: [
        ...state.backgroundTasks,
        {
          ...task,
          id,
          startedAt: Date.now(),
        },
      ],
    }));
    return id;
  },

  finishBackgroundTask: (taskId) =>
    set((state) => ({
      backgroundTasks: state.backgroundTasks.filter((t) => t.id !== taskId),
    })),
}));

export function subscribeTransferProgress(): () => void {
  if (!isTauriRuntime()) return () => {};
  let disposed = false;
  let unlisten: (() => void) | undefined;

  void listen<TransferProgressEvent>("transfer-progress", (e) => {
    if (disposed) return;
    useTransferStore.getState().updateProgress(e.payload);
  })
    .then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    unlisten?.();
  };
}
