"use client";

import { useState } from "react";
import { reviewTutorMemory, type TutorMemory } from "@/lib/chat/tutorApi";

const KIND_LABEL = { preference: "学习偏好", difficulty: "自述困难", commitment: "学习约定" };

export function TutorMemoryList({
  token, memories, onChange,
}: { token: string; memories: TutorMemory[]; onChange: () => void }) {
  if (memories.length === 0) {
    return <p className="mt-3 text-xs leading-5 text-white/45">交流中出现的新线索会先请你核对，确认后再用于后续带学。</p>;
  }
  return (
    <div className="mt-3 space-y-3">
      {memories.map((memory) => (
        <MemoryItem key={`${memory.memory_id}:${memory.version}`} token={token} memory={memory} onChange={onChange} />
      ))}
    </div>
  );
}

function MemoryItem({ token, memory, onChange }: {
  token: string; memory: TutorMemory; onChange: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(memory.content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = memory.status === "pending";
  const submit = async (status: "confirmed" | "rejected" | "forgotten") => {
    if (!content.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await reviewTutorMemory(token, memory, status, editing ? content.trim() : undefined);
      onChange();
    } catch {
      setError("未能保存，记录可能已更新。请刷新后重试。");
    } finally {
      setBusy(false);
    }
  };
  const buttonClass = "text-[11px] text-[#ffd85f]/85 disabled:opacity-40 hover:text-[#ffd85f]";
  return (
    <div className="border-b border-white/10 pb-3 last:border-0 last:pb-0">
      <p className="text-[10px] text-white/40">
        {KIND_LABEL[memory.kind]} · {memory.scope === "account" ? "账户" : "当前主线"} · {pending ? "待确认" : "已确认"}
      </p>
      {editing ? (
        <textarea aria-label="纠正这条学习记忆" value={content} maxLength={240} rows={3}
          disabled={busy} onChange={(event) => setContent(event.target.value)}
          className="mt-2 w-full resize-y rounded-2xl border-0 bg-white p-3 text-xs leading-5 text-[#303030] outline-none focus-visible:ring-2 focus-visible:ring-[#ffd85f]/70" />
      ) : <p className="mt-1 break-words text-xs leading-5 text-white/75">{memory.content}</p>}
      <details className="mt-1 text-[11px] leading-5 text-white/40">
        <summary className="cursor-pointer">查看原话依据 · 第 {memory.version} 版</summary>
        <p className="mt-1 break-words">“{memory.evidence}”</p>
      </details>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-2">
        {(pending || editing) && <button type="button" disabled={busy || content.trim().length < 2}
          className={buttonClass} onClick={() => void submit("confirmed")}>{busy ? "保存中…" : "确认记住"}</button>}
        <button type="button" disabled={busy} className={buttonClass}
          onClick={() => { setEditing(!editing); setContent(memory.content); }}>
          {editing ? "取消修改" : "纠正"}
        </button>
        <button type="button" disabled={busy} className="text-[11px] text-white/45 hover:text-white/75 disabled:opacity-40"
          title={pending ? "不把这条线索加入长期记忆" : "停止长期记忆召回；原始对话仍保留"}
          onClick={() => void submit(pending ? "rejected" : "forgotten")}>
          {pending ? "不记住" : "忘记这条"}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-[11px] text-rose-200">{error}</p>}
    </div>
  );
}
