import type {
  AgentStep, DebateRound, JudgeVerdict, LearningPath, ResourceCard, ResourceDelta,
} from "@/lib/types";
import type { StoredTutorTurn } from "./tutorApi";

export type ChatStatus = "idle" | "streaming" | "done" | "error";

export interface Turn {
  id: number;
  userMessage: string;
  status: ChatStatus;
  startedAt: number;
  durationMs: number | null;
  steps: AgentStep[];
  cards: Map<string, ResourceCard>;
  debateRounds: DebateRound[];
  verdict: JudgeVerdict | null;
  path: LearningPath | null;
  assistantMessage: string;
  error: string | null;
}

export type ChatAction =
  | { type: "start"; message: string; displayMessage?: string }
  | { type: "restore"; payload: StoredTutorTurn[] }
  | { type: "agent_step"; payload: AgentStep }
  | { type: "resource_card"; payload: ResourceCard }
  | { type: "resource_delta"; payload: ResourceDelta }
  | { type: "debate_round"; payload: DebateRound }
  | { type: "judge_verdict"; payload: JudgeVerdict }
  | { type: "learning_path"; payload: LearningPath }
  | { type: "assistant_message"; payload: string }
  | { type: "done" }
  | { type: "error"; payload: string }
  | { type: "reset" };

function newTurn(id: number, message: string, displayMessage?: string): Turn {
  return {
    id, userMessage: displayMessage || message, status: "streaming",
    startedAt: Date.now(), durationMs: null, steps: [], cards: new Map(),
    debateRounds: [], verdict: null, path: null, assistantMessage: "", error: null,
  };
}

function updateLast(turns: Turn[], fn: (turn: Turn) => Turn): Turn[] {
  if (turns.length === 0) return turns;
  return [...turns.slice(0, -1), fn(turns[turns.length - 1])];
}

export function chatReducer(turns: Turn[], action: ChatAction): Turn[] {
  switch (action.type) {
    case "start":
      return [...turns, newTurn(turns.length, action.message, action.displayMessage)];
    case "restore":
      return action.payload.map((turn, id) => ({
        ...newTurn(id, turn.user_message), status: "done",
        startedAt: new Date(turn.created_at).getTime(), assistantMessage: turn.assistant_message,
      }));
    case "agent_step":
      return updateLast(turns, (turn) => ({ ...turn, steps: [...turn.steps, action.payload] }));
    case "resource_card":
      return updateLast(turns, (turn) => {
        const cards = new Map(turn.cards);
        const key = action.payload.task_id || `card-${cards.size}`;
        cards.set(key, { ...action.payload, streaming: false });
        return { ...turn, cards };
      });
    case "resource_delta":
      return updateLast(turns, (turn) => {
        const cards = new Map(turn.cards);
        const key = action.payload.task_id || `card-${cards.size}`;
        const previous = cards.get(key);
        const base = action.payload.reset || !previous ? "" : previous.content;
        cards.set(key, {
          type: action.payload.type || previous?.type || "doc", task_id: action.payload.task_id,
          content: base + action.payload.delta, streaming: true,
        });
        return { ...turn, cards };
      });
    case "debate_round":
      return updateLast(turns, (turn) => ({ ...turn, debateRounds: [...turn.debateRounds, action.payload] }));
    case "judge_verdict":
      return updateLast(turns, (turn) => ({ ...turn, verdict: action.payload }));
    case "learning_path":
      return updateLast(turns, (turn) => ({ ...turn, path: action.payload }));
    case "assistant_message":
      return updateLast(turns, (turn) => ({ ...turn, assistantMessage: action.payload }));
    case "done":
      return updateLast(turns, (turn) => turn.status === "streaming"
        ? { ...turn, status: "done", durationMs: Date.now() - turn.startedAt } : turn);
    case "error":
      return updateLast(turns, (turn) => ({
        ...turn, status: "error", error: action.payload, durationMs: Date.now() - turn.startedAt,
      }));
    case "reset":
      return [];
  }
}
