"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Eye, Pencil, Plus, RefreshCw, Send, Save } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { useDraftGuard } from "@/lib/learner/useDraftGuard";
import { changeAnnouncementState, getManagedAnnouncements, saveAnnouncement } from "@/lib/management/api";
import type { AnnouncementFilter, AnnouncementPage, ManagedAnnouncement } from "@/lib/management/types";
import shared from "./Management.module.css";
import styles from "./Announcements.module.css";

const STATES = { draft: "草稿", published: "已发布", withdrawn: "已撤回" };
const date = (value: string) => new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export function AnnouncementManagement() {
  const { auth } = useAuthSession();
  const [data, setData] = useState<AnnouncementPage | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<AnnouncementFilter>("");
  const [preview, setPreview] = useState(false);
  const editor = useRef<HTMLElement>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<ManagedAnnouncement | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const saving = useRef(false);
  const dirty = title !== (selected?.title ?? "") || content !== (selected?.content ?? "");
  const editable = !selected || selected.state === "draft";
  useDraftGuard(dirty);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    getManagedAnnouncements(auth.access_token, page, filter, controller.signal).then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch(() => { if (!controller.signal.aborted) { setData(null); setError("公告列表暂时无法读取，请重试。"); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth.access_token, page, filter, revision]);
  const select = (item: ManagedAnnouncement | null) => {
    if (busy || (dirty && !window.confirm("切换公告会放弃未保存内容，是否继续？"))) return;
    setSelected(item); setTitle(item?.title ?? ""); setContent(item?.content ?? ""); setPreview(Boolean(item && item.state !== "draft")); setError(""); setMessage("");
    if (window.matchMedia("(max-width: 760px)").matches) editor.current?.scrollIntoView({ behavior: "instant", block: "start" });
  };
  const save = async () => {
    if (saving.current || !editable) return;
    saving.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const item = await saveAnnouncement(auth.access_token, { title, content, expected_version: selected?.version }, selected?.announcement_id);
      setSelected(item); setTitle(item.title); setContent(item.content); setRevision((value) => value + 1);
      setMessage("草稿已保存，发布后才会出现在学习端通知中。");
    } catch (cause: unknown) { setError(cause instanceof Error && cause.message.includes("409") ? "公告已被更新，请复制保留草稿后重新读取。" : "公告未能保存，编辑内容仍保留。"); }
    finally { saving.current = false; setBusy(false); }
  };
  const changeState = async (action: "publish" | "withdraw") => {
    if (!selected || dirty || saving.current) return;
    if (action === "withdraw" && !window.confirm("确认撤回这条公告？学习端将不再展示。")) return;
    saving.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const item = await changeAnnouncementState(auth.access_token, selected, action);
      setSelected(item); setRevision((value) => value + 1);
      setMessage(action === "publish" ? "公告已发布，学习者打开通知即可查看。" : "公告已撤回。");
      window.dispatchEvent(new Event("learner:notifications"));
    } catch (cause: unknown) { setError(cause instanceof Error && cause.message.includes("409") ? "公告状态已变化，请重新读取后操作。" : "操作未能完成，请重新读取核对状态。"); }
    finally { saving.current = false; setBusy(false); }
  };
  return <section className={shared.page}>
    <header className={shared.pageHeader}><div><p className={shared.eyebrow}>发布与沟通</p><h1>系统公告</h1><p>将重要更新整理成简明通知，送达学习者的铃铛。</p></div><div className={shared.actions}><button type="button" className={shared.iconButton} disabled={loading || busy} onClick={() => { setError(""); setRevision((value) => value + 1); }} aria-label="刷新公告列表"><RefreshCw size={15} aria-hidden /></button><button type="button" className={shared.button} disabled={busy} onClick={() => select(null)}><Plus size={14} aria-hidden />新建公告</button></div></header>
    {error ? <p className={shared.message} role="alert">{error}</p> : null}{message ? <p className={shared.message} role="status">{message}</p> : null}
    <div className={styles.workspace}>
      <section className={`${shared.card} ${styles.directory}`} aria-busy={loading}>
        <header className={shared.cardHead}><div><h2>公告记录</h2><p>按发布状态查找通知</p></div><span className={shared.pill}>{loading ? "—" : data ? data.total : "—"} 条</span></header>
        <div className={styles.filters} aria-label="公告状态筛选">{(["", "draft", "published", "withdrawn"] as const).map((state) => <button type="button" key={state} aria-pressed={filter === state} disabled={busy} onClick={() => { setFilter(state); setPage(1); }}>{state ? STATES[state] : "全部"}</button>)}</div>
        <div className={styles.items}>{loading ? <div className={shared.empty}>正在加载公告…</div> : data?.items.length ? data.items.map((item) => <button type="button" key={item.announcement_id} className={styles.item} aria-pressed={selected?.announcement_id === item.announcement_id} disabled={busy} onClick={() => select(item)}>
          <div><span className={shared.pill} data-state={item.state}>{STATES[item.state]}</span><time>{date(item.updated_at)}</time></div><h3>{item.title}</h3><p>{item.content}</p><footer><span>{item.read_count} 人已读</span><span>版本 {item.version}</span></footer>
        </button>) : <div className={shared.empty}><Bell size={22} aria-hidden /><strong>{data ? filter ? "这个状态下还没有公告" : "写下第一条通知" : "公告记录暂不可用"}</strong><p>{data ? "新建公告并保存为草稿，确认内容后再发布。" : "请刷新重试。"}</p>{data ? <button type="button" className={shared.quiet} onClick={() => select(null)} disabled={busy}><Plus size={13} aria-hidden />新建公告</button> : null}</div>}</div>
        <footer className={shared.pagination}><span>{page} / {Math.max(1, Math.ceil((data?.total ?? 0) / 20))}</span><div><button type="button" className={shared.quiet} disabled={page <= 1 || loading || busy} onClick={() => setPage((value) => value - 1)}>上一页</button><button type="button" className={shared.quiet} disabled={!data || page * 20 >= data.total || loading || busy} onClick={() => setPage((value) => value + 1)}>下一页</button></div></footer>
      </section>
      <section ref={editor} className={`${shared.card} ${styles.editor}`} aria-busy={busy}>
        <header className={shared.cardHead}><div><p className={shared.eyebrow}>{selected ? `版本 ${selected.version} · ${STATES[selected.state]}` : "新建通知"}</p><h2>{preview ? "通知预览" : selected ? editable ? "编辑草稿" : "公告内容" : "写一条公告"}</h2></div><div className={styles.mode}><button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}><Pencil size={13} aria-hidden />内容</button><button type="button" aria-pressed={preview} onClick={() => setPreview(true)}><Eye size={13} aria-hidden />预览</button></div></header>
        <form onSubmit={(event) => { event.preventDefault(); void save(); }} className={styles.form}>
          <div className={styles.body}>
            {preview ? <article className={styles.preview}><div className={styles.previewHeading}><span><Bell size={15} aria-hidden />系统通知</span><small>{selected?.state === "published" ? date(selected.published_at) : "发布后在铃铛中查看"}</small></div><h3>{title || "公告标题"}</h3><p>{content || "写下公告正文，在这里查看通知的阅读效果。"}</p></article> : <fieldset disabled={busy || !editable}><label>公告标题<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="用一句话说清楚这条通知" /><small>{title.length} / 120</small></label><label>通知正文<textarea value={content} onChange={(event) => setContent(event.target.value)} rows={14} maxLength={10000} required placeholder="填写更新内容、发生时间，或需要学习者注意的事项。" /><small>以纯文本展示，段落与换行将保留。</small></label></fieldset>}
            <p className={styles.delivery}>{selected?.state === "published" ? `发布于 ${date(selected.published_at)} · ${selected.read_count} 人已读。更新内容请发布新公告。` : selected?.state === "withdrawn" ? "公告已撤回，保留发布与阅读记录。" : "草稿仅管理员可见。发布后进入学习端铃铛通知。"}</p>
          </div>
          <footer className={styles.editorFoot}><div><span>{dirty ? "有未保存的修改" : selected ? STATES[selected.state] : "先保存，再发布"}</span><small>{content.length} / 10000 字</small></div><div className={shared.actions}>{editable ? <button type="submit" className={shared.quiet} disabled={busy || !dirty || !title.trim() || !content.trim()}><Save size={14} aria-hidden />{busy ? "正在保存…" : "保存草稿"}</button> : null}{selected?.state === "draft" ? <button type="button" className={shared.button} disabled={busy || dirty} onClick={() => void changeState("publish")}><Send size={14} aria-hidden />发布公告</button> : selected?.state === "published" ? <button type="button" className={shared.quiet} disabled={busy} onClick={() => void changeState("withdraw")}>撤回公告</button> : null}</div></footer>
        </form>
      </section>
    </div>
  </section>;
}
