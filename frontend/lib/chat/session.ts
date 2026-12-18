const CHAT_KEY = "reflexlearn_sid";
const TUTOR_KEY = "reflexlearn_tutor_sid";

export function getStoredSession(tutor: boolean): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(tutor ? TUTOR_KEY : CHAT_KEY) || "";
}

export function storeSession(sessionId: string, tutor: boolean): void {
  if (typeof window !== "undefined" && sessionId) {
    window.sessionStorage.setItem(tutor ? TUTOR_KEY : CHAT_KEY, sessionId);
  }
}

export function clearSession(tutor: boolean): void {
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(tutor ? TUTOR_KEY : CHAT_KEY);
  }
}

export function clearAllChatSessions(): void {
  clearSession(false);
  clearSession(true);
  if (typeof window !== "undefined") window.localStorage.removeItem(CHAT_KEY);
}
