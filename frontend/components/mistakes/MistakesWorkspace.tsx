"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, NotebookPen, Plus, RefreshCw } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { createMistake } from "@/lib/mistakes/api";
import { STATUS_LABEL, type EntryContext } from "@/lib/mistakes/types";
import { useMistakes } from "./useMistakes";
import { MistakeLibrary } from "./MistakeLibrary";
import { MistakeForm } from "./MistakeForm";
import { MistakeDetail } from "./MistakeDetail";
import styles from "./MistakesWorkspace.module.css";

export function MistakesWorkspace({ initial }: { initial: EntryContext }) {
  const { auth } = useAuthSession();
  return <MistakesContent key={`${auth.user.tenant_id}:${auth.user.user_id}:${JSON.stringify(initial)}`} token={auth.access_token} userId={auth.user.user_id} initial={initial} />;
}
function MistakesContent({ token, userId, initial }: { token: string; userId: string; initial: EntryContext }) {
  const state = useMistakes(token, initial, userId);
  const [creating, setCreating] = useState(initial.create === "1");
  const [formDirty, setFormDirty] = useState(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  const dirty = formDirty || reviewDirty;
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    const navigate = (event: MouseEvent) => {
      if (!dirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const target = new URL(link.href);
      if (target.pathname === window.location.pathname && target.search === window.location.search) return;
      if (!window.confirm("还有未保存的错题或复盘内容，确定离开吗？")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", warn); document.addEventListener("click", navigate, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", navigate, true); };
  }, [dirty]);
  const select = (id: string) => {
    if (state.busy) return;
    if (id === state.selectedId && !creating) return;
    if (dirty && !window.confirm("还有未保存的内容，确定切换错题吗？")) return;
    setReviewDirty(false); setFormDirty(false); setCreating(false); state.select(id);
  };
  const beginCreate = () => {
    if (creating) return;
    if (reviewDirty && !window.confirm("复盘内容尚未保存，确定记录新错题吗？")) return;
    setReviewDirty(false); setCreating(true);
  };
  const hasLibrary = state.loaded && state.items.length > 0;
  const firstEntry = state.loaded && !state.items.length && !state.selectedId;
  const showForm = creating || firstEntry;
  return <section className={styles.page}>
    <header className={styles.header}>
      <h1>错题复盘</h1>
      <div className={styles.headerActions}>
        <Link href="/resources">学习资源<ArrowUpRight size={14} aria-hidden /></Link>
        <button className={styles.iconButton} aria-label="刷新错题" title="刷新错题" disabled={dirty || state.loading || Boolean(state.busy)} onClick={() => void state.reload()}><RefreshCw size={16} aria-hidden /></button>
        {!showForm && !state.loading && <button className={styles.primary} disabled={Boolean(state.busy)} onClick={beginCreate}><Plus size={16} aria-hidden />记录错题</button>}
      </div>
    </header>
    {hasLibrary && <div className={styles.overview}><div className={styles.counts}><span><strong>{state.loading ? "—" : state.items.length}</strong> 条记录</span>{(["open", "reviewing", "reviewed"] as const).map((status) => <span key={status}><i data-status={status} /><strong>{state.loading ? "—" : state.items.filter((item) => item.status === status).length}</strong>{STATUS_LABEL[status]}</span>)}</div></div>}
    {state.error ? <p className={styles.error} role="alert">{state.error}
      {!state.loaded && <button type="button" className={styles.link} disabled={state.loading || Boolean(state.busy)} onClick={() => void state.reload()}>重新读取错题列表</button>}
    </p> : null}{state.message ? <p className={styles.notice} role="status">{state.message}</p> : null}
    <div className={styles.workspace} data-single={!hasLibrary} data-reading={!hasLibrary || Boolean(state.selectedId) || showForm}>
      {hasLibrary && <MistakeLibrary items={state.items} selectedId={creating ? "" : state.selectedId} onSelect={select} loading={state.loading} />}
      <div className={styles.reading}>
        {showForm ? <MistakeForm token={token} initial={initial} busy={Boolean(state.busy) || state.loading} onDirty={setFormDirty} onClose={firstEntry ? undefined : () => { if (formDirty && !window.confirm("这条错题尚未保存，确定关闭吗？")) return; setFormDirty(false); setCreating(false); }} onSave={async (value) => {
          let id = "";
          const success = await state.run("create", async () => { const item = await createMistake(token, value); id = item.mistake_id; return item; });
          if (success) {
            setFormDirty(false);
            setCreating(false);
            state.select(id);
            if (!state.loaded) await state.reload();
          }
          return success;
        }} /> : state.selected ? <MistakeDetail key={state.selected.mistake_id} item={state.selected} token={token} busy={state.busy} onRun={state.run} onDirty={setReviewDirty} onBack={() => select("")} /> : <div className={styles.readerEmpty}>
          <NotebookPen size={32} strokeWidth={1.4} aria-hidden />
          <h2>{state.loading ? "正在读取错题…" : !state.loaded ? "错题读取失败" : state.selectedId ? "没有找到这条错题" : "请选择一道错题"}</h2>
          {state.selectedId && !state.loading && <button className={styles.link} onClick={() => select("")}>返回目录</button>}
        </div>}
      </div>
    </div>
  </section>;
}
