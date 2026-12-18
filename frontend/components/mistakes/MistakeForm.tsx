"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import { getLibrary } from "@/lib/resourceLibraryApi";
import { getErrorMessage } from "@/lib/apiClient";
import type { EntryContext, MistakeInput } from "@/lib/mistakes/types";
import styles from "./MistakesWorkspace.module.css";

interface Props { token: string; initial: EntryContext; busy: boolean; onSave: (value: MistakeInput) => Promise<boolean>; onClose?: () => void; onDirty: (value: boolean) => void }
export function MistakeForm({ token, initial, busy, onSave, onClose, onDirty }: Props) {
  const [question, setQuestion] = useState(initial.question ?? "");
  const [answer, setAnswer] = useState("");
  const [expected, setExpected] = useState("");
  const [concept, setConcept] = useState(initial.topic ?? "");
  const [source, setSource] = useState(initial.resource ? `saved:${initial.resource}` : initial.catalog ? `catalog:${initial.catalog}` : "none");
  const [options, setOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [sourceError, setSourceError] = useState("");
  const [reading, setReading] = useState(true);
  const saving = useRef(false);
  const nodeId = initial.node && /^\d+$/.test(initial.node) && Number.isSafeInteger(Number(initial.node)) ? Number(initial.node) : null;
  useEffect(() => { onDirty(Boolean(question || answer || expected || concept || source !== "none" || nodeId)); }, [question, answer, expected, concept, source, nodeId, onDirty]);
  useEffect(() => {
    const controller = new AbortController();
    getLibrary(token, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setOptions([...data.items.map((item) => ({ value: `saved:${item.resource_id}`, label: `我的资料 · ${item.title}` })), ...data.catalog.map((item) => ({ value: `catalog:${item.catalog_id}`, label: `资源目录 · ${item.title}` }))]);
      if (data.degraded.length) setSourceError("部分来源暂时无法读取，可保留当前来源或稍后再试。");
    }).catch((cause: unknown) => { if (!controller.signal.aborted) setSourceError(getErrorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [token]);
  const sourceOptions = [{ value: "none", label: "独立练习" }, ...options];
  if (source !== "none" && !options.some((entry) => entry.value === source)) sourceOptions.push({ value: source, label: "从来源页面带入的资料（保存时核对）" });
  return <section className={styles.formPanel} aria-labelledby="new-mistake-title">
    <header className={styles.sectionHead}><h2 id="new-mistake-title">记录错题</h2>{onClose && <button type="button" className={styles.iconButton} onClick={onClose} disabled={busy} aria-label="关闭记录表单"><X size={18} /></button>}</header>
    <form onSubmit={async (event) => {
      event.preventDefault(); if (busy || saving.current) return; saving.current = true;
      try { const saved = await onSave({ question: question.trim(), answer: answer.trim(), expected: expected.trim(), concept: concept.trim(), source_resource_id: source.startsWith("saved:") ? source.slice(6) : "", source_catalog_id: source.startsWith("catalog:") ? source.slice(8) : "", source_item_id: nodeId }); if (saved) onDirty(false); }
      finally { saving.current = false; }
    }}>
      <fieldset disabled={busy} className={styles.fieldset}>
        <label>题目<textarea required maxLength={12000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="输入题目或粘贴代码" rows={3} /></label>
        <label>我的作答<textarea required maxLength={12000} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="输入原答案或解题过程" rows={3} /></label>
        <div className={styles.formGrid}><label>知识点（选填）<input maxLength={120} value={concept} onChange={(event) => setConcept(event.target.value)} placeholder="例如，循环边界" /></label><div className={styles.field}><span>资料来源（选填）</span><ResourceSelect label="错题资料来源" value={source} options={sourceOptions} onChange={setSource} disabled={reading || busy} /></div></div>
        {sourceError ? <p className={styles.hint} role="status">{sourceError}</p> : null}
        {nodeId ? <p className={styles.notice}>已关联学习节点 #{nodeId}</p> : null}
        <details className={styles.optional}><summary>参考答案（选填）</summary><textarea aria-label="参考答案" maxLength={12000} value={expected} onChange={(event) => setExpected(event.target.value)} rows={3} /></details>
        <div className={styles.formActions}><button className={styles.primary} type="submit" disabled={!question.trim() || !answer.trim()}>{busy ? "正在保存…" : "保存并开始复盘"}</button><p className={styles.hint}>原作答会保留，重新作答单独记录。</p></div>
      </fieldset>
    </form>
  </section>;
}
