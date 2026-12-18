"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookmarkPlus, Send } from "lucide-react";
import { askDocument, saveDocumentNote, type DocumentAnswer, type DocumentDetail, type DocumentUpdate, type QuestionAction } from "@/lib/knowledge/api";
import { getErrorMessage } from "@/lib/apiClient";
import SpaceMarkdown from "@/components/spaces/detail/SpaceMarkdown";
import styles from "./KnowledgeWorkspace.module.css";

type ToolTab = "note" | "ask";
export function DocumentTools({ document, token, section, excerpt, onExcerptUsed, onDirty, onUpdated, onLocate }: {
  document: DocumentDetail; token: string; section: number; excerpt: string;
  onExcerptUsed: () => void; onDirty: (dirty: boolean) => void;
  onUpdated: (value: DocumentUpdate) => void; onLocate: (section: number) => void;
}) {
  const [tab, setTab] = useState<ToolTab>("note");
  const [note, setNote] = useState(document.note);
  const [persisted, setPersisted] = useState(document.note);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<DocumentAnswer | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const currentSection = document.sections[section];

  useEffect(() => { onDirty(note !== persisted); }, [note, persisted, onDirty]);
  useEffect(() => () => { controller.current?.abort(); onDirty(false); }, [onDirty]);
  useEffect(() => {
    generation.current += 1; controller.current?.abort(); setAsking(false); setError(""); setAnswer(null);
  }, [section]);
  useEffect(() => {
    if (!excerpt) return;
    const next = `${note}${note ? "\n\n" : ""}> ${excerpt.replace(/\n/g, "\n> ")}\n\n— 摘自《${document.title}》· ${currentSection?.heading || "正文"}\n`;
    if (next.length > 12000) setError("笔记最多12000字，请先精简内容再加入摘录。");
    else { setNote(next); setMessage(""); }
    setTab("note"); setPreview(false); onExcerptUsed();
  }, [excerpt, note, onExcerptUsed, document.title, currentSection?.heading]);

  const save = async () => {
    const submitted = note;
    setSaving(true); setError(""); setMessage("");
    try {
      await saveDocumentNote(token, document.doc_id, submitted);
      setPersisted(submitted); setMessage("笔记已保存"); onUpdated({ doc_id: document.doc_id, note: submitted });
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };
  const ask = async (action: QuestionAction) => {
    if (!currentSection || asking) return;
    controller.current?.abort();
    const active = new AbortController(); controller.current = active;
    const turn = ++generation.current;
    setAsking(true); setError(""); setAnswer(null);
    try {
      const result = await askDocument(token, document.doc_id, section, question.trim() || "请解释本章节", action, active.signal);
      if (turn !== generation.current) return;
      setAnswer(result);
    } catch (cause: unknown) { if (!active.signal.aborted) setError(getErrorMessage(cause)); }
    finally { if (turn === generation.current) setAsking(false); }
  };
  return <section className={styles.tools}>
    <div className={styles.toolTabs} role="group" aria-label="阅读工具"><button type="button" aria-pressed={tab === "note"} onClick={() => setTab("note")}>我的笔记{note !== persisted ? " · 未保存" : ""}</button><button type="button" aria-pressed={tab === "ask"} onClick={() => setTab("ask")}>围绕资料提问</button></div>
    {tab === "note" ? <div className={styles.toolBody}>
      <div className={styles.toolHead}><p>记录自己的理解、摘录与待验证的问题。</p><button type="button" className={styles.link} onClick={() => setPreview(!preview)}>{preview ? "继续编辑" : "预览"}</button></div>
      {preview ? <div className={styles.notePreview}>{note ? <SpaceMarkdown content={note} /> : <p className={styles.hint}>写下第一条收获。</p>}</div> : <textarea className={`ws-scroll ${styles.note}`} value={note} maxLength={12000} onChange={(event) => { setNote(event.target.value); setMessage(""); }} aria-label="资料学习笔记" placeholder="## 我的理解&#10;&#10;## 关键摘录&#10;&#10;## 还没想通的问题" />}
      <div className={styles.actions}><button type="button" className={styles.secondary} disabled={saving || note === persisted} onClick={() => void save()}>{saving ? "正在保存…" : "保存笔记"}</button><span className={styles.hint} role="status">{message || `${note.length} / 12000 · 仅自己可见`}</span></div>
    </div> : <div className={styles.toolBody}>
      <p className={styles.hint}>基于所选章节：{currentSection?.heading || "暂无正文"}。可核对引用，不会将回答视为掌握记录。</p>
      <div className={styles.quickActions}>{([{ action: "explain", label: "解释这一章" }, { action: "summarize", label: "总结要点" }, { action: "practice", label: "出一道自测题" }] as const).map((item) => <button type="button" key={item.action} disabled={asking || !currentSection} onClick={() => void ask(item.action)}>{item.label}</button>)}</div>
      <form className={styles.question} onSubmit={(event) => { event.preventDefault(); void ask("ask"); }}><label className={styles.hidden} htmlFor="document-question">关于本章节的问题</label><textarea id="document-question" value={question} maxLength={1200} onChange={(event) => setQuestion(event.target.value)} placeholder="这一段为什么这样推导？" /><button type="submit" aria-label="向导师提问" disabled={asking || !currentSection || !question.trim()}><Send size={16} aria-hidden /></button></form>
      {asking ? <p className={styles.hint} role="status">正在结合章节整理回答…</p> : null}
      {answer ? <div className={styles.answer}><SpaceMarkdown content={answer.text} />
        {answer.truncated ? <p className={styles.hint}>本次使用该章节前24000字，后续内容未发送给导师。</p> : null}
        {answer.citations.length ? <div className={styles.citations}>{answer.citations.map((citation, index) => <button key={citation.section} type="button" onClick={() => onLocate(citation.section)}><strong>[{index + 1}] {citation.heading} <ArrowUpRight size={13} aria-hidden /></strong><span>{citation.excerpt}</span></button>)}</div> : <p className={styles.hint}>本次回答未标注资料引用，请结合正文核对。</p>}
        <button type="button" className={styles.link} onClick={() => {
          const next = `${note}\n\n## 导师讨论 · ${currentSection?.heading || "正文"}\n\n${answer.text}\n\n来源：《${document.title}》所选章节；AI回答待自己核对。`;
          if (next.length > 12000) { setError("笔记最多12000字，请先精简内容再加入回答。"); return; }
          setNote(next); setMessage(""); setTab("note"); setPreview(false);
        }}><BookmarkPlus size={14} aria-hidden />将回答加入笔记草稿</button>
      </div> : null}
    </div>}
    {error ? <p className={styles.message} role="alert">{error}</p> : null}
  </section>;
}
