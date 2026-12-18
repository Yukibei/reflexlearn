"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { getErrorMessage } from "@/lib/apiClient";
import { saveLibraryResource, type CreateLibraryResource, type ResourceInputKind, type ResourceSaved } from "@/lib/resourceLibraryApi";
import { isExternalHref, isSearchHref } from "../resourceView";
import { ResourceSelect } from "./ResourceSelect";
import styles from "./ResourceLibrary.module.css";

const KINDS: Array<{ value: ResourceInputKind; label: string }> = [
  { value: "blog", label: "博客 / 社区帖子" }, { value: "oer", label: "公开课程章节" },
  { value: "external_video", label: "外部视频" }, { value: "official_doc", label: "官方文档" },
  { value: "reading", label: "其他阅读链接" }, { value: "doc", label: "站内知识卡" },
  { value: "quiz", label: "站内练习" }, { value: "code", label: "站内代码笔记" },
];

export function ResourceAddForm({ token, onSaved, onClose }: { token: string; onSaved: () => Promise<void>; onClose: () => void }) {
  const [kind, setKind] = useState<ResourceInputKind>("blog");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<ResourceSaved | null>(null);
  const internal = ["doc", "quiz", "code"].includes(kind);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const tags = [...new Set(value("tags").split(/[,，]/).map((tag) => tag.trim()).filter(Boolean))];
    setError(""); setSaved(null);
    if (tags.length > 8 || tags.some((tag) => tag.length > 40)) {
      setError("最多填写8个标签，每个不超过40字。"); return;
    }
    if (!internal && (!isExternalHref(value("href")) || isSearchHref(value("href")))) {
      setError("请填写具体文章、课程或视频的 HTTP / HTTPS 链接，不能使用平台搜索页。"); return;
    }
    const input: CreateLibraryResource = {
      type: kind, title: value("title"), summary: value("summary"), author: value("author"),
      language: value("language"), tags, href: internal ? "" : value("href"),
      content: internal ? value("content") : "", estimated_minutes: value("minutes") ? Number(value("minutes")) : null,
    };
    setBusy(true);
    try {
      const result = await saveLibraryResource(token, input);
      setSaved(result);
      try { await onSaved(); }
      catch { setError("资料已经保存，列表同步失败，请稍后重新读取；也可直接进入学习页。"); }
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  };

  return (
    <form id="resource-add" className={`${styles.card} ${styles.form}`} onSubmit={(event) => void submit(event)} aria-labelledby="resource-add-heading">
      <div className={styles.cardTop}><h2 id="resource-add-heading">留下一份值得学的资料</h2><button type="button" className={styles.textLink} onClick={onClose} disabled={busy}>收起</button></div>
      <p>{internal ? "整理你自己的 Markdown 知识卡、练习或代码，保存后可在站内阅读。" : "保存具体来源链接和自己的摘要，正文在原平台阅读。博客、社区帖子和课程章节都可以加入。"}</p>
      <fieldset disabled={busy} className={styles.fields}>
        <label className={styles.field}>内容形式<ResourceSelect label="内容形式" value={kind} options={KINDS} onChange={(value) => setKind(value as ResourceInputKind)} disabled={busy} /></label>
        <label className={styles.field}>标题<input name="title" required maxLength={200} placeholder="具体文章或章节的名称" /></label>
        {internal ? <label className={`${styles.field} ${styles.full}`}>Markdown 正文<textarea name="content" key="content" required maxLength={60000} rows={10} placeholder="## 核心知识点，或用代码块记录实践" /></label>
          : <label className={`${styles.field} ${styles.full}`}>来源链接<input key="href" name="href" type="url" required maxLength={2000} placeholder="https://… 具体文章 / 帖子 / 课程章节" /></label>}
        <label className={`${styles.field} ${styles.full}`}>自己的摘要（选填）<textarea name="summary" maxLength={1000} rows={3} placeholder="这份资料讲了什么，准备解决哪个学习问题？" /></label>
        <label className={styles.field}>作者 / 机构（选填）<input name="author" maxLength={120} placeholder="保留原作者署名" /></label>
        <label className={styles.field}>语言（选填）<input name="language" maxLength={30} placeholder="中文 / 英文" /></label>
        <label className={styles.field}>标签（选填）<input name="tags" maxLength={320} placeholder="机器学习，梯度下降（逗号分隔）" /></label>
        <label className={styles.field}>预计分钟（选填）<input name="minutes" type="number" min={1} max={10080} step={1} placeholder="不知道就留空" /></label>
      </fieldset>
      {error ? <p role="alert">{error}</p> : null}
      {saved ? <p role="status">{saved.duplicate ? "这份资料已经在你的资源库中。" : "已保存到我的资源。"} <Link className={styles.textLink} href={`/resources/${saved.resource_id}`}>进入学习页 →</Link></p> : null}
      <div className={styles.actions}><button type="submit" disabled={busy} className={styles.secondary}>{busy ? "正在保存…" : "保存到我的资源"}</button><span className={styles.hint}>仅对当前账户可见，可重复使用在不同学习节点。</span></div>
    </form>
  );
}
