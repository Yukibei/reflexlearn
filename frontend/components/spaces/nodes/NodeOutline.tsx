"use client";

import { useState, type FormEvent } from "react";
import { saveNodeOutline } from "@/lib/goals/nodeApi";
import { getErrorMessage } from "@/lib/apiClient";
import type { SpacePathStep } from "@/lib/types";

export function NodeOutline({ step, token, onChanged }: { step: SpacePathStep; token: string; onChanged: () => void }) {
  const [points, setPoints] = useState(step.knowledge_points.join("\n"));
  const [objective, setObjective] = useState(step.objective);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!step.item_id) return;
    setSaving(true); setMessage("");
    try {
      await saveNodeOutline(token, step.item_id, points.split("\n").map((point) => point.trim()).filter(Boolean), objective);
      setMessage("已保存知识点和完成要求。"); onChanged();
    } catch (cause: unknown) { setMessage(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };
  return <details className="mt-3 text-xs leading-5"><summary className="cursor-pointer py-2 text-[var(--ws-accent)]">完善本节点的知识点与完成要求</summary><form onSubmit={(event) => void save(event)} className="mt-2 space-y-3"><label className="block">知识点（一行一个，最多12项）<textarea rows={3} value={points} onChange={(event) => setPoints(event.target.value)} maxLength={1600} disabled={saving} className="ws-scroll ws-dashboard-scroll mt-2 w-full rounded-xl border border-[var(--ws-line)] bg-white/65 p-3 text-sm" /></label><label className="block">完成要求<textarea rows={3} value={objective} onChange={(event) => setObjective(event.target.value)} maxLength={2000} disabled={saving} className="ws-scroll ws-dashboard-scroll mt-2 w-full rounded-xl border border-[var(--ws-line)] bg-white/65 p-3 text-sm" /></label><button type="submit" disabled={saving} className="rounded-full border border-[var(--ws-line)] px-3.5 py-2 disabled:opacity-50">{saving ? "保存中…" : "保存节点内容"}</button>{message ? <p role="status">{message}</p> : null}</form></details>;
}
