"use client";

import { TutorMemoryList } from "@/components/chat/memory/TutorMemoryList";
import type { TutorMemory } from "@/lib/chat/tutorApi";
import styles from "@/components/learner/LearnerWorkspace.module.css";

export function ProfileEvidence({ token, memories, onChange }: {
  token: string; memories: TutorMemory[]; onChange: () => void;
}) {
  return <details className={styles.receipt}>
    <summary>导师提取的学习线索 · {memories.filter((item) => item.status === "pending").length} 条待核对</summary>
    <p>这里保留原话依据。候选先由你确认；确认后用于带学，不能替代上方的知识自评。</p>
    <TutorMemoryList token={token} memories={memories} onChange={onChange} />
  </details>;
}
