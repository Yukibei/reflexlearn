"use client";

import { useRef, useState } from "react";
import { FileUp, LockKeyhole, X } from "lucide-react";
import { uploadDocument } from "@/lib/knowledge/api";
import { getErrorMessage } from "@/lib/apiClient";
import styles from "./KnowledgeWorkspace.module.css";

export function DocumentUpload({ token, onUploaded, onClose }: {
  token: string; onUploaded: (id: string) => Promise<void>; onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const upload = async () => {
    if (!file || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await uploadDocument(token, file, title);
      if (result.status !== "queued" && (!result.pg_written || result.chunks === 0)) {
        setError(result.pg_written ? "已记录这次上传，但尚未提取到可读正文。请检查文件内容或换一个文件重试。" : "这份资料尚未完整保存，请稍后重新上传。");
        if (result.pg_written) await onUploaded(result.doc_id);
      } else {
        setMessage(result.status === "queued" ? "已加入处理队列，完成后可在目录中阅读。" : result.qdrant_written > 0 ? "资料已保存，可以阅读并查看索引状态。" : "正文已保存，可以阅读；检索索引暂未完成。");
        await onUploaded(result.doc_id);
        setFile(null); setTitle("");
      }
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <section className={styles.upload} aria-label="上传个人资料">
    <header><div><h2>把资料放进来</h2><p>讲义、论文和自己的笔记，都可以从这里开始。</p></div><button type="button" onClick={onClose} disabled={busy} aria-label="收起上传"><X size={18} /></button></header>
    <form onSubmit={(event) => { event.preventDefault(); void upload(); }}>
      <button type="button" disabled={busy} className={styles.dropzone} data-dragging={dragging}
        onClick={() => input.current?.click()} onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
        onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy) setFile(event.dataTransfer.files.item(0)); }}>
        <FileUp size={24} aria-hidden /><strong>{file?.name || "拖入文件，或点击选择"}</strong><span>PDF、Word、PPT、Markdown、TXT、HTML · 每次一份</span>
      </button>
      <input ref={input} type="file" accept=".pdf,.docx,.pptx,.md,.txt,.html,.htm" className={styles.hidden} onChange={(event) => setFile(event.target.files?.item(0) ?? null)} />
      <div className={styles.uploadFoot}><label className={styles.nameField}>资料名称<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} disabled={busy} placeholder={file?.name || "留空则使用文件名"} /></label>
        <span className={styles.privacy}><LockKeyhole size={14} aria-hidden />仅自己可见</span><button className={styles.primary} disabled={!file || busy} type="submit">{busy ? "正在上传与处理…" : "上传资料"}</button></div>
    </form>
    {error ? <p className={styles.message} role="alert">{error}</p> : null}
    {message ? <p className={styles.hint} role="status">{message}</p> : null}
  </section>;
}
