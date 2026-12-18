"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

import { PageHeader } from "@/components/workspace";
import { getTutorAction } from "@/components/chat/TutorActionBar";
import {
  TutorStudio,
  type InitialTutorRequest,
} from "@/components/chat/TutorStudio";
import { useAuthSession } from "@/lib/authContext";

function getInitialTutorRequest(
  actionId: string | null,
  topic: string | null,
): InitialTutorRequest | null {
  if (actionId === "explain") {
    const subject = topic?.trim() || "当前学习内容";
    return {
      displayMessage: `解释：${subject}`,
      skill: "explain",
      message:
        `请结合当前学习主线和已确认的学习记忆，用直观例子、必要的公式和一道自测题解释“${subject}”，并指出常见误区。`,
    };
  }
  if (actionId === "practice" && topic?.trim()) {
    const subject = topic.trim();
    return {
      displayMessage: `练习：${subject}`,
      skill: "practice",
      message: `请围绕“${subject}”逐题带我练习。先给一道题和作答要求，等我回答后再反馈理由，不提前公布答案或推断长期薄弱点。`,
    };
  }
  const action = getTutorAction(actionId);
  return action ? { message: action.prompt, displayMessage: action.label, skill: action.skill } : null;
}

function ChatPageContent() {
  const { auth, onLogout } = useAuthSession();
  const searchParams = useSearchParams();
  const initialRequest = getInitialTutorRequest(
    searchParams.get("action"),
    searchParams.get("topic"),
  );

  return (
    <section className="ws-page lg:h-full">
      <PageHeader title="牛牛 AI 学习导师" />
      <TutorStudio
        token={auth.access_token}
        user={auth.user}
        onLogout={onLogout}
        initialRequest={initialRequest ? { ...initialRequest, goalId: searchParams.get("goal") || undefined } : null}
      />
    </section>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="ws-dashboard-card h-72 animate-pulse" />}>
      <ChatPageContent />
    </Suspense>
  );
}
