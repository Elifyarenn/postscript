/** The moderation queue's query, shared by the list and the detail screen. */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { REPORT_CATEGORIES, type ModerationReport } from "@/api/community-types";

export type QueueState = "open" | "closed";

export function useReports(state: QueueState, enabled = true) {
  return useQuery({
    queryKey: ["moderation", state],
    queryFn: () => api<{ reports: ModerationReport[] }>("/moderation/reports", { query: { state } }),
    enabled,
  });
}

export const STATUS_LABELS: Record<ModerationReport["status"], string> = {
  open: "Açık",
  removed: "Kaldırıldı",
  dismissed: "Reddedildi",
};

export function categoryLabel(value: string): string {
  return REPORT_CATEGORIES.find((option) => option.value === value)?.label ?? value;
}
