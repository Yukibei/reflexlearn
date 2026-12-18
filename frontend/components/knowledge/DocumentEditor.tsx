"use client";

import { useState } from "react";
import { editDocument, type DocumentDetail, type DocumentUpdate } from "@/lib/knowledge/api";
import { getErrorMessage } from "@/lib/apiClient";
import styles from "./KnowledgeWorkspace.module.css";

export function DocumentEditor({ document, token, onSaved, onClose }: {
  document: DocumentDetail; token: string; onSaved: (value: DocumentUpdate) => void; onClose: () => void;
}) {
  const [title, setTitle] = useState(document.title);
  const [collection, setCollection] = useState(document.collection);
  const [tags, setTags] = useState(document.tags.join("，"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true); setError("");
    try {
      const updated = await editDocument(token, document.doc_id, { title: title.trim(), collection: collection.trim(), tags: tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean) });
      onSaved({ doc_id: updated.doc_id, title: updated.title, collection: updated.collection, tags: updated.tags }); onClose();
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <form className={styles.editor} onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <label>资料名称<input required value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} disabled={busy} /></label>
    <label>所属专题<input value={collection} maxLength={60} placeholder="例如：机器学习课程" onChange={(event) => setCollection(event.target.value)} disabled={busy} /></label>
    <label>标签<input value={tags} placeholder="用逗号分隔，最多8个" onChange={(event) => setTags(event.target.value)} disabled={busy} /></label>
    <div className={styles.actions}><button type="submit" className={styles.secondary} disabled={busy || !title.trim()}>{busy ? "保存中…" : "保存整理"}</button><button type="button" className={styles.link} disabled={busy} onClick={onClose}>取消</button></div>
    {error ? <p className={styles.message} role="alert">{error}</p> : null}
  </form>;
}
