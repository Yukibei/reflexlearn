"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { updatePlanItemStatus, type PlanItemStatus } from "@/lib/planApi";
import type { SpacePathStep } from "@/lib/types";

export function NodeFeedback({ step, token, onChanged }: { step: SpacePathStep; token: string; onChanged: () => void }) {
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!step.item_id) return null;

  const save = async (status: PlanItemStatus) => {
    setSaving(true);
    setError("");
    try {
      await updatePlanItemStatus(token, step.item_id as number, status, note, selected);
      onChanged();
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };

  return (
    <div className="mt-4 border-t border-dashed border-[var(--ws-line)] pt-4 text-xs leading-5">
      <p className="font-medium text-[var(--ws-ink)]">完成反馈</p>
      <p className="mt-1 text-[#747474]">打开资料不会自动完成节点。阅读、观看或练习后记录收获；本次记录属于用户自评，不代表测验通过或已掌握。</p>
      {step.mastery_status === "done" ? (
        <div className="mt-3 space-y-2">
          <p className="whitespace-pre-wrap break-words text-[#505050]">{step.learning_feedback?.note || "该节点此前已标记完成，尚未记录完成依据。"}</p>
          {step.learning_feedback ? <p className="text-[#747474]">用户自评 · {new Date(step.learning_feedback.recorded_at).toLocaleString("zh-CN")}</p> : null}
          <button type="button" disabled={saving} onClick={() => void save("in_progress")} className="underline underline-offset-4">{saving ? "保存中…" : "撤销节点完成，继续学习"}</button>
          <p className="text-[#747474]">撤销节点不会删除资源或改回已记录的资源学习状态。</p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {step.resources.length > 0 ? <fieldset className="ws-scroll ws-dashboard-scroll max-h-36 space-y-2"><legend className="mb-2 text-[#747474]">勾选这次已完成的资料（可选，将同步标记为学完）</legend>{step.resources.map((resource) => <label key={resource.resource_id} className="flex items-start gap-2"><input type="checkbox" disabled={saving} checked={selected.includes(resource.resource_id)} onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, resource.resource_id] : ids.filter((id) => id !== resource.resource_id))} className="mt-1 accent-[#77621d]" /><span className="min-w-0 break-words">{resource.title}</span></label>)}</fieldset> : <p className="text-[#747474]">尚未关联资料，也可以记录在外部学习或实践的情况。</p>}
          <label className="block"><span>学习收获、练习答案或外部实践说明</span><textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} disabled={saving} placeholder="例如：我理解了均方误差，并手算了一个样本的预测误差……" className="ws-scroll ws-dashboard-scroll mt-2 w-full resize-y rounded-xl border border-[var(--ws-line)] bg-white/65 p-3 text-sm outline-none focus:border-[#77621d]" /></label>
          <div className="flex flex-wrap gap-2">
            {step.mastery_status === "not_started" ? <button type="button" disabled={saving} onClick={() => void save("in_progress")} className="rounded-full border border-[var(--ws-line)] px-3.5 py-2">开始本节点</button> : null}
            <button type="button" disabled={saving || note.trim().length < 5} onClick={() => void save("done")} className="rounded-full bg-[#ffd85f] px-3.5 py-2 font-medium text-[#303030] disabled:opacity-50">{saving ? "保存中…" : "保存反馈并完成节点"}</button>
          </div>
        </div>
      )}
      {error ? <p role="alert" className="mt-2 text-rose-700">{error}</p> : null}
    </div>
  );
}
