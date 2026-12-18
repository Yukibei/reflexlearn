"use client";

import { useState, type FormEvent } from "react";
import { addNodeMaterial, type MaterialKind } from "@/lib/goals/nodeApi";
import { getErrorMessage } from "@/lib/apiClient";
import type { SpaceResource } from "@/lib/types";

interface Props { itemId: number; token: string; resources: SpaceResource[]; onChanged: () => void }
const kinds: { value: MaterialKind; label: string }[] = [
  { value: "doc", label: "站内知识卡" }, { value: "quiz", label: "练习内容" },
  { value: "code", label: "代码案例" }, { value: "external_video", label: "外部视频" },
  { value: "reading", label: "外部文档 / 课程章节" },
];

export function NodeMaterialForm({ itemId, token, resources, onChanged }: Props) {
  const [kind, setKind] = useState<MaterialKind>("doc");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [href, setHref] = useState("");
  const [minutes, setMinutes] = useState("");
  const [existing, setExisting] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const external = kind === "external_video" || kind === "reading";
  const field = "w-full rounded-xl border border-[var(--ws-line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[#77621d]";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await addNodeMaterial(token, itemId, existing ? { resource_id: existing } : {
        type: kind, title, content: external ? "" : content, href: external ? href : "",
        estimated_minutes: minutes ? Number(minutes) : null,
      });
      setTitle(""); setContent(""); setHref(""); setExisting(""); setMinutes("");
      onChanged();
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };

  return (
    <details className="mt-3 text-xs leading-5">
      <summary className="cursor-pointer py-2 font-medium text-[var(--ws-accent)]">添加学习资料或整理知识卡</summary>
      <form onSubmit={(event) => void submit(event)} className="mt-2 space-y-3 rounded-2xl bg-white/40 p-3.5">
        {resources.length ? <label className="block space-y-1"><span>使用此目标已有资料</span><select disabled={saving} value={existing} onChange={(event) => setExisting(event.target.value)} className={field}><option value="">新增资料</option>{resources.map((resource) => <option key={resource.resource_id} value={resource.resource_id}>{resource.title}</option>)}</select></label> : null}
        {!existing ? <>
          <label className="block space-y-1"><span>资料形式</span><select value={kind} onChange={(event) => setKind(event.target.value as MaterialKind)} disabled={saving} className={field}>{kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className="block space-y-1"><span>标题</span><input value={title} onChange={(event) => setTitle(event.target.value)} disabled={saving} required maxLength={200} className={field} /></label>
          {external ? <label className="block space-y-1"><span>具体视频 / 文档 / 章节链接</span><input type="url" required disabled={saving} value={href} onChange={(event) => setHref(event.target.value)} maxLength={2000} placeholder="https://…" className={field} /><span className="block text-[#747474]">仅保存来源，不下载内容；有效的B站视频条目可使用官方播放器。搜索页不能作为学习资源。</span></label> : <label className="block space-y-1"><span>正文（支持 Markdown）</span><textarea required disabled={saving} value={content} onChange={(event) => setContent(event.target.value)} maxLength={60000} rows={6} placeholder="## 核心概念\n解释、示例、常见误区和练习……" className={`${field} ws-scroll ws-dashboard-scroll resize-y`} /></label>}
          <label className="block space-y-1"><span>预计分钟数（可留空）</span><input type="number" min={1} max={600} step={1} value={minutes} onChange={(event) => setMinutes(event.target.value)} disabled={saving} className={field} /></label>
        </> : null}
        <button type="submit" disabled={saving} className="rounded-full bg-[#303030] px-3.5 py-2 font-medium text-white disabled:opacity-50">{saving ? "保存中…" : "保存并关联本节点"}</button>
        {error ? <p role="alert" className="text-rose-700">{error}</p> : null}
      </form>
    </details>
  );
}
