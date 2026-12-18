import { apiJson } from "@/lib/apiClient";
import type { TodaySummary } from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export type TutorSkill = "auto" | "coach" | "clarify" | "explain" | "practice" | "review" | "interview";
export type TutorActionSkill = TutorSkill | "generate";

export interface TutorMemory {
  memory_id: string;
  turn_id: string;
  goal_id: number | null;
  kind: "preference" | "difficulty" | "commitment";
  scope: "account" | "goal";
  content: string;
  evidence: string;
  status: "pending" | "confirmed" | "rejected" | "forgotten";
  version: number;
  created_at: string;
}

export interface TutorContext {
  today: TodaySummary;
  opening: string;
  memories: TutorMemory[];
}

export interface StoredTutorTurn {
  turn_id: string;
  user_message: string;
  assistant_message: string;
  skill: Exclude<TutorSkill, "auto">;
  created_at: string;
}

export function getTutorContext(token: string, signal?: AbortSignal): Promise<TutorContext> {
  return apiJson<TutorContext>(`${API_BASE}/tutor/context`, token, { cache: "no-store", signal });
}

export async function getTutorHistory(
  token: string, sessionId: string, goalId: string, signal: AbortSignal,
): Promise<StoredTutorTurn[]> {
  const params = new URLSearchParams({ session_id: sessionId, goal_id: goalId });
  const result = await apiJson<{ turns: StoredTutorTurn[] }>(
    `${API_BASE}/tutor/history?${params}`, token, { cache: "no-store", signal },
  );
  return result.turns;
}

export function reviewTutorMemory(
  token: string, memory: TutorMemory,
  status: "confirmed" | "rejected" | "forgotten", content?: string,
): Promise<TutorMemory> {
  return apiJson<TutorMemory>(`${API_BASE}/tutor/memories/${memory.memory_id}`, token, {
    method: "PATCH",
    body: JSON.stringify({ status, version: memory.version, ...(content ? { content } : {}) }),
  });
}
