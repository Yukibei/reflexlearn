"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { saveResourceNote } from "@/lib/resourceLibraryApi";
import SpaceMarkdown from "@/components/spaces/detail/SpaceMarkdown";
import styles from "./ResourceLibrary.module.css";

export function ResourceNote({ token, resourceId, initialNote }: { token: string; resourceId: string; initialNote: string }) {
  const [note, setNote] = useState(initialNote);
  const [persisted, setPersisted] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true); setMessage(""); setError("");
    const submitted = note;
    try { await saveResourceNote(token, resourceId, submitted); setPersisted(submitted); setMessage("笔记已保存"); }
    catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  };
  return (
    <section className={`${styles.card} ${styles.form}`} aria-labelledby="resource-note-heading">
      <div className={styles.cardTop}><h2 id="resource-note-heading">我的学习笔记</h2><button type="button" className={styles.textLink} onClick={() => setPreview(!preview)}>{preview ? "继续编辑" : "预览 Markdown"}</button></div>
      <p>记下关键概念、实践结果和仍有疑问的地方，回到路径节点时再提交本次学习反馈。</p>
      {preview ? <div className={styles.note}>{note ? <SpaceMarkdown content={note} /> : <p>还没有笔记，切回编辑写下第一条收获。</p>}</div>
        : <label className={styles.field}><span className="sr-only">学习笔记正文</span><textarea className={styles.note} value={note} maxLength={12000} onChange={(event) => { setNote(event.target.value); setMessage(""); }} placeholder="## 我的理解&#10;用自己的话解释…&#10;&#10;## 实践与疑问&#10;记录验证过程和卡住的地方…" /></label>}
      <div className={styles.actions}><button type="button" disabled={busy || note === persisted} className={styles.secondary} onClick={() => void save()}>{busy ? "正在保存…" : "保存笔记"}</button><span className={styles.hint} role="status">{message || (note !== persisted ? "有尚未保存的修改" : "笔记仅自己可见，支持 Markdown")}</span><span className={styles.hint}>{note.length} / 12000</span></div>
      {error ? <p role="alert">{error}，草稿仍保留在编辑框。</p> : null}
    </section>
  );
}
