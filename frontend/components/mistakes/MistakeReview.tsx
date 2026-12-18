"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import { confirmCause, saveAttempt } from "@/lib/mistakes/api";
import {
  CAUSES, OUTCOME_LABEL, dateLabel, type MistakeCategory, type MistakeItem,
  type ReviewOutcome, type MistakeAction,
} from "@/lib/mistakes/types";
import styles from "./MistakesWorkspace.module.css";

const Markdown = dynamic(() => import("@/components/spaces/detail/SpaceMarkdown"));

export interface ReviewProps {
  item: MistakeItem;
  token: string;
  busy: MistakeAction | null;
  onRun: (action: MistakeAction, job: () => Promise<MistakeItem>, message?: string) => Promise<boolean>;
  onDirty: (value: boolean) => void;
}

export function CauseReview({ item, token, busy, onRun, onDirty }: ReviewProps) {
  const saved = item.analysis.reflection;
  const [category, setCategory] = useState<MistakeCategory>(saved?.confirmed ? saved.category : "待确认");
  const [cause, setCause] = useState(saved?.confirmed ? saved.cause : "");
  const dirty = category !== (saved?.confirmed ? saved.category : "待确认")
    || cause !== (saved?.confirmed ? saved.cause : "");
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);

  return (
    <section className={styles.section} id="mistake-cause">
      <div className={styles.sectionHead}>
        <div><h3>错因分析</h3></div>
        {saved?.confirmed ? <span className={styles.status} data-status="reviewed">本人已确认</span> : null}
      </div>
      {saved && !saved.confirmed ? (
        <div className={styles.notice}>
          <p>{saved.cause}</p>
          {saved.evidence.length ? <ul>{saved.evidence.map((entry, index) => <li key={index}>{entry}</li>)}</ul> : null}
          <p>以下由你结合实际作答确认，不是自动诊断。</p>
        </div>
      ) : null}
      <form onSubmit={async (event) => {
        event.preventDefault();
        const success = await onRun("cause",
          () => confirmCause(token, item.mistake_id, category, cause.trim()),
          "错因已确认，可以安排补救学习。");
        if (success) setCause(cause.trim());
      }}>
        <fieldset className={styles.fieldset} disabled={Boolean(busy)}>
          <div className={styles.field}>
            <span>主要错因</span>
            <ResourceSelect label="主要错因" value={category}
              onChange={(value) => setCategory(value as MistakeCategory)}
              options={[{ value: "待确认", label: "选择错因" },
                ...CAUSES.map((value) => ({ value, label: value }))]} />
          </div>
          <label>
            错因说明
            <textarea value={cause} onChange={(event) => setCause(event.target.value)}
              required maxLength={1500} rows={3}
              placeholder="例如，参数更新时把减法写成了加法" />
          </label>
          <div className={styles.actions}>
            <button className={styles.secondary}
              disabled={category === "待确认" || !cause.trim() || (!dirty && Boolean(saved?.confirmed))}>
              {busy === "cause" ? "正在保存…" : saved?.confirmed ? "更新错因" : "确认并保存错因"}
            </button>
            <span className={styles.hint}>修改错因会重新开始复盘，需要重新整理补救计划。</span>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

export function AttemptReview({ item, token, busy, onRun, onDirty }: ReviewProps) {
  const [answer, setAnswer] = useState("");
  const [reflection, setReflection] = useState("");
  const [outcome, setOutcome] = useState<ReviewOutcome>("needs_work");
  const dirty = Boolean(answer || reflection || outcome !== "needs_work");
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);

  return (
    <section className={styles.section} id="mistake-retry">
      <div className={styles.sectionHead}>
        <div><h3>解题过程</h3></div>
        <span className={styles.hint}>{item.analysis.attempts.length} 次重做记录</span>
      </div>
      <form onSubmit={async (event) => {
        event.preventDefault();
        const success = await onRun("attempt",
          () => saveAttempt(token, item.mistake_id, { answer: answer.trim(), reflection: reflection.trim(), outcome }),
          "重新作答已保存，原作答仍然保留。");
        if (success) { setAnswer(""); setReflection(""); setOutcome("needs_work"); }
      }}>
        <fieldset disabled={Boolean(busy)} className={styles.fieldset}>
          <div className={styles.retryLayout}>
            <label>
              本次作答
              <textarea value={answer} onChange={(event) => setAnswer(event.target.value)}
                required maxLength={12000} rows={10} placeholder="写下完整推理、代码或验证过程。" />
            </label>
            <div className={styles.retryAside}>
              <label>
                修正依据
                <textarea value={reflection} onChange={(event) => setReflection(event.target.value)}
                  required maxLength={3000} rows={5} placeholder="说明修正依据、验证结果，或仍需补充的地方。" />
              </label>
              <div className={styles.field}>
                <span>本次自评</span>
                <ResourceSelect label="本次自评" value={outcome}
                  onChange={(value) => setOutcome(value as ReviewOutcome)}
                  options={(Object.keys(OUTCOME_LABEL) as ReviewOutcome[]).map((value) => ({ value, label: OUTCOME_LABEL[value] }))} />
              </div>
            </div>
          </div>
          <div className={styles.retryFooter}>
            <button className={styles.primary} disabled={!answer.trim() || !reflection.trim()}>
              {busy === "attempt" ? "正在保存…" : "保存这次作答"}
            </button>
          </div>
        </fieldset>
      </form>
      {item.analysis.attempts.length ? (
        <details className={styles.history}>
          <summary>查看重新作答记录 · {item.analysis.attempts.length} 次</summary>
          {[...item.analysis.attempts].reverse().map((attempt, index) => (
            <article key={attempt.attempt_id} className={styles.attempt}>
              <div className={styles.listMeta}>
                <strong>第 {item.analysis.attempts.length - index} 次重做</strong>
                <span>{dateLabel(attempt.created_at)} · 自评：{OUTCOME_LABEL[attempt.outcome]}</span>
              </div>
              <Markdown content={attempt.answer} />
              <p className={styles.hint}>复盘记录</p>
              <Markdown content={attempt.reflection} />
            </article>
          ))}
        </details>
      ) : null}
    </section>
  );
}
