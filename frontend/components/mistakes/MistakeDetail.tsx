"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, BookOpenText, Link2 } from "lucide-react";
import { prepareMistake, setReviewStatus } from "@/lib/mistakes/api";
import { STATUS_LABEL, dateLabel } from "@/lib/mistakes/types";
import { CauseReview, AttemptReview, type ReviewProps } from "./MistakeReview";
import { RemedialPath } from "./RemedialPath";
import styles from "./MistakesWorkspace.module.css";

const Markdown = dynamic(() => import("@/components/spaces/detail/SpaceMarkdown"), { loading: () => <p className={styles.hint}>正在整理排版…</p> });
const VIEWS = [{ id: "arrange", label: "整理错题" }, { id: "learn", label: "补救学习" }, { id: "retry", label: "重新作答" }] as const;
type ReviewView = typeof VIEWS[number]["id"];
interface Props extends ReviewProps { onBack: () => void }

export function MistakeDetail({ item, token, busy, onRun, onDirty, onBack }: Props) {
  const [view, setView] = useState<ReviewView>("arrange");
  const [causeDirty, setCauseDirty] = useState(false);
  const [attemptDirty, setAttemptDirty] = useState(false);
  useEffect(() => { onDirty(causeDirty || attemptDirty); }, [causeDirty, attemptDirty, onDirty]);
  const { origin, reflection, remedial_plan: plan, targeted_resources: resources, attempts } = item.analysis;
  const latest = attempts.at(-1);
  const canComplete = reflection?.confirmed && latest && latest.outcome !== "needs_work" && (!reflection.confirmed_at || latest.created_at >= reflection.confirmed_at);
  const query = (item.concept || item.question.slice(0, 80)).replace(/【演示】/g, "").trim();
  const resourceHref = origin.catalog_id ? `/resources/catalog/${encodeURIComponent(origin.catalog_id)}` : item.source_resource_id ? `/resources/${encodeURIComponent(item.source_resource_id)}` : "";
  const reviewProps = { item, token, busy, onRun };
  const tabId = (id: ReviewView) => `mistake-${item.mistake_id}-tab-${id}`;
  const panelId = (id: ReviewView) => `mistake-${item.mistake_id}-panel-${id}`;

  return <article className={styles.detail}>
    <header className={styles.detailHead}>
      <button type="button" className={`${styles.link} ${styles.mobileBack}`} onClick={onBack}><ArrowLeft size={14} aria-hidden />返回错题目录</button>
      <div className={styles.listMeta}><span className={styles.status} data-status={item.status}>{STATUS_LABEL[item.status]}</span><span>{dateLabel(item.created_at)} · {attempts.length} 次重做</span></div>
      <h2>{item.concept || "错题详情"}</h2>
      <div className={styles.sources}>
        <Link2 size={13} aria-hidden /><span>{origin.resource_title || origin.node_title ? "来自学习记录" : "独立练习"}</span>
        {resourceHref ? <Link href={resourceHref}>{origin.resource_title || "查看来源资料"}<ArrowUpRight size={12} aria-hidden /></Link> : null}
        {origin.item_id && origin.goal_id ? <Link href={`/spaces/${encodeURIComponent(origin.goal_id)}#path-item-${origin.item_id}`}>{origin.node_title || "来源学习节点"}<ArrowUpRight size={12} aria-hidden /></Link> : null}
      </div>
      {item.question.includes("【演示】") || item.concept.includes("【演示】") ? <p className={styles.notice}>演示记录 · 用于体验复盘流程，不代表你的真实练习。</p> : null}
      <div className={styles.workflow} role="tablist" aria-label="错题复盘工作区" onKeyDown={(event) => {
        const index = VIEWS.findIndex((entry) => entry.id === view);
        const next = event.key === "ArrowRight" ? (index + 1) % VIEWS.length : event.key === "ArrowLeft" ? (index + VIEWS.length - 1) % VIEWS.length : event.key === "Home" ? 0 : event.key === "End" ? VIEWS.length - 1 : -1;
        if (next < 0) return;
        event.preventDefault();
        setView(VIEWS[next].id);
        document.getElementById(tabId(VIEWS[next].id))?.focus();
      }}>
        {VIEWS.map((entry, index) => <button key={entry.id} type="button" role="tab" id={tabId(entry.id)} aria-controls={panelId(entry.id)} aria-selected={view === entry.id} tabIndex={view === entry.id ? 0 : -1} onClick={() => setView(entry.id)}><span>{String(index + 1).padStart(2, "0")}</span>{entry.label}</button>)}
      </div>
    </header>

    <div className={styles.detailBody}>
      <div className={styles.panel} role="tabpanel" id={panelId("arrange")} aria-labelledby={tabId("arrange")} hidden={view !== "arrange"} tabIndex={0}>
        <div className={styles.arrange}>
          <section className={styles.section}>
            <div className={styles.sectionHead}><div><h3>原题</h3></div></div>
            <div className={styles.question}><Markdown content={item.question} /></div>
            <p className={styles.answerLabel}>原作答</p>
            <div className={styles.original}><Markdown content={item.answer} /></div>
            <details className={styles.reference}><summary>参考答案</summary>{item.expected ? <Markdown content={item.expected} /> : <p className={styles.bodyText}>尚未提供参考要点，请回到来源资料核对，或向导师提问。</p>}</details>
            <div className={styles.actions}>
              <button className={styles.link} disabled={Boolean(busy) || Boolean(reflection?.confirmed)} onClick={() => void onRun("reflect", () => prepareMistake(token, item.mistake_id, "reflect"), "对照依据已整理，请结合实际作答确认错因。")}>{busy === "reflect" ? "正在整理…" : "分析作答差异"}</button>
              <Link className={styles.link} href={`/chat?action=explain&topic=${encodeURIComponent(query)}`}>向导师请教<ArrowUpRight size={13} aria-hidden /></Link>
            </div>
          </section>
          <CauseReview {...reviewProps} onDirty={setCauseDirty} />
        </div>
        <div className={styles.completion}><button type="button" className={styles.secondary} onClick={() => { setView("learn"); document.getElementById(tabId("learn"))?.focus(); }}>补救学习<ArrowRight size={14} aria-hidden /></button></div>
      </div>

      <div className={styles.panel} role="tabpanel" id={panelId("learn")} aria-labelledby={tabId("learn")} hidden={view !== "learn"} tabIndex={0}>
        <section className={styles.section}>
          <div className={styles.sectionHead}><div><h3>补救计划</h3></div><BookOpenText size={16} className={styles.mutedIcon} aria-hidden /></div>
          {!reflection?.confirmed || causeDirty ? <p className={styles.notice}>补救步骤需要已保存的错因。<button type="button" className={styles.link} onClick={() => setView("arrange")}>返回整理错题<ArrowLeft size={13} aria-hidden /></button></p> : null}
          <div className={styles.actions}>
            <button className={styles.secondary} disabled={Boolean(busy) || !reflection?.confirmed || causeDirty} onClick={() => void onRun("plan", () => prepareMistake(token, item.mistake_id, "plan"), "补救步骤已整理。")}>{busy === "plan" ? "正在整理…" : plan ? "重新整理补救步骤" : "安排补救步骤"}</button>
            <button className={styles.link} disabled={Boolean(busy)} onClick={() => void onRun("resources", () => prepareMistake(token, item.mistake_id, "resources"), "已按当前知识点匹配可访问的资料。")}>{busy === "resources" ? "正在匹配…" : resources ? "重新匹配资料" : "匹配补救资料"}</button>
          </div>
          {plan ? <div className={styles.plan}><p className={styles.hint}>{plan.summary || plan.strategy}</p><ol>{plan.steps.map((step, index) => <li key={step.task_id}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{step.objective}</strong><p>{step.rationale}</p></div>{step.estimated_minutes > 0 ? <small>约 {step.estimated_minutes} 分钟</small> : null}</li>)}</ol></div> : null}
          <RemedialPath key={plan ? `${plan.steps.map((step) => step.task_id).join("-")}:${reflection?.confirmed_at}` : "none"} {...reviewProps} />
          {resources ? <div className={styles.resourceSection}><p className={styles.hint}>{resources.message}</p><div className={styles.resourceList}>{resources.resources.map((resource) => <article key={`${resource.type}:${resource.resource_id}`} className={styles.resource}><span className={styles.resourceSource}>{resource.source_label || "历史匹配记录"}</span>{resource.href ? <Link href={resource.href}>{resource.title}<ArrowUpRight size={14} aria-hidden /></Link> : <strong>{resource.title}</strong>}<p>{resource.summary || "请进入资料页核对正文与适用范围。"}</p>{resource.reason ? <small>{resource.reason}</small> : null}{!resource.href ? <small>这条历史记录没有入口，请重新匹配资料。</small> : null}</article>)}</div></div> : null}
          <Link className={styles.moreLink} href={`/resources?q=${encodeURIComponent(query)}#resource-results`}>查找更多资料<ArrowUpRight size={13} aria-hidden /></Link>
        </section>
        <div className={styles.completion}><button type="button" className={styles.primary} onClick={() => { setView("retry"); document.getElementById(tabId("retry"))?.focus(); }}>开始重新作答<ArrowRight size={14} aria-hidden /></button></div>
      </div>

      <div className={styles.panel} role="tabpanel" id={panelId("retry")} aria-labelledby={tabId("retry")} hidden={view !== "retry"} tabIndex={0}>
        <div className={styles.retryBanner}><h3>独立重做</h3><span>第 {attempts.length + 1} 次作答</span></div>
        <details className={styles.retryContext} open><summary>原题</summary><div className={`${styles.retryQuestion} ws-scroll`}><Markdown content={item.question} /></div></details>
        <AttemptReview {...reviewProps} onDirty={setAttemptDirty} />
        <details className={styles.reference}><summary>原作答与参考答案</summary><p className={styles.answerLabel}>原作答</p><Markdown content={item.answer} />{item.expected ? <><p className={styles.answerLabel}>参考要点</p><Markdown content={item.expected} /></> : <p className={styles.hint}>尚未提供参考要点，请回到来源资料核对。</p>}</details>
        <footer className={styles.completion}>
          <div><h3>{item.status === "reviewed" ? "这次复盘已完成" : "复盘结果"}</h3><p>{item.status === "reviewed" ? `完成于 ${dateLabel(item.analysis.reviewed_at ?? 0)}，需要巩固时可继续复盘。` : "确认错因后，保存新的作答并自评有改进，即可完成复盘。"}</p></div>
          <button className={styles.primary} disabled={Boolean(busy) || causeDirty || attemptDirty || (item.status !== "reviewed" && !canComplete)} onClick={() => void onRun(item.status === "reviewed" ? "reopen" : "review", () => setReviewStatus(token, item.mistake_id, item.status === "reviewed" ? "reviewing" : "reviewed"), item.status === "reviewed" ? "已重新开始复盘。" : "本次复盘已完成。")}>{busy === "review" || busy === "reopen" ? "正在保存…" : item.status === "reviewed" ? "继续复盘" : <><Check size={15} aria-hidden />完成本次复盘</>}</button>
        </footer>
      </div>
    </div>
  </article>;
}
