"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { KnowledgeRadar } from "./ProfileGauges";
import { LEVELS, type Dossier, type KnowledgeAxis } from "@/lib/learner/types";
import styles from "@/components/learner/LearnerWorkspace.module.css";

const SELF_REPORTS = [
  "我还没有学习过这个知识点。",
  "我接触过这个概念，但还不清楚如何使用。",
  "我需要提示或参考资料才能继续。",
  "我认为自己可以独立完成相关练习。",
  "我认为自己可以解释原理，并应用到新问题中。",
];

export function ProfileOverview({ dossier, onChange, disabled, editing }: {
  dossier: Dossier; onChange: (next: Dossier) => void; disabled: boolean; editing: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [concept, setConcept] = useState("");
  const active = Math.min(selected, Math.max(0, dossier.knowledge.length - 1));
  const axis = dossier.knowledge[active];
  const update = (change: Partial<KnowledgeAxis>) => onChange({
    ...dossier, knowledge: dossier.knowledge.map((item, index) => index === active ? { ...item, ...change } : item),
  });
  const chooseLevel = (level: KnowledgeAxis["level"]) => {
    if (axis && axis.level !== level) update({ level, evidence: SELF_REPORTS.includes(axis.evidence) ? "" : axis.evidence });
  };
  return <section className={styles.card}>
    <header className={styles.cardHead}><h2>知识自评</h2><span className={styles.pill}>0–4 级</span></header>
    {axis && <KnowledgeRadar axes={dossier.knowledge} selected={active} onSelect={setSelected} />}
    {!editing ? <div className={styles.knowledgeView}>
      {axis ? <div className={styles.knowledgeEvidence}><div><h3>{axis.concept}</h3><span className={styles.pill}>{axis.level === null ? "尚未自评" : LEVELS[axis.level]}</span></div><p>{axis.evidence || "暂无自评说明"}</p></div> : <p className={styles.hint}>暂无自评知识点</p>}
    </div> : <fieldset disabled={disabled} className={styles.form} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className={styles.scale} aria-label="选择要编辑的知识维度">{dossier.knowledge.map((item, index) => <button type="button" key={item.concept} aria-pressed={active === index} onClick={() => setSelected(index)}>{item.concept}</button>)}</div>
      {axis ? <div className={styles.axisEditor}>
        <div className={styles.cardHead}><h3>{axis.concept}</h3><button type="button" className={styles.quiet} aria-label={`移除维度${axis.concept}`} onClick={() => {
          if (!window.confirm(`移除“${axis.concept}”会一并移除该项自评和说明，保存画像后生效。确定移除吗？`)) return;
          onChange({ ...dossier, knowledge: dossier.knowledge.filter((_, index) => index !== active) }); setSelected(0);
        }}><X size={13} aria-hidden />移除</button></div>
        <div className={styles.scale} aria-label="选择当前知识自评等级">
          <button type="button" aria-pressed={axis.level === null} onClick={() => chooseLevel(null)}>暂不确定</button>
          {LEVELS.map((label, level) => <button key={label} type="button" aria-pressed={axis.level === level} onClick={() => chooseLevel(level)}>{level} · {label}</button>)}
        </div>
        {axis.level !== null ? <div className={styles.form} style={{ marginTop: 16 }}><button type="button" className={styles.quiet} aria-pressed={axis.evidence === SELF_REPORTS[axis.level]} onClick={() => update({ evidence: SELF_REPORTS[axis.level!] })}>{SELF_REPORTS[axis.level]}</button></div> : null}
        <label className={styles.label} style={{ marginTop: 16 }}>我的自评说明{axis.level === null ? " · 可选" : " · 点选上方自述或自行填写"}
          <textarea className={styles.textarea} rows={3} maxLength={500} value={axis.evidence} onChange={(event) => update({ evidence: event.target.value })} placeholder="例如：能独立写出更新公式，但还解释不清学习率为什么会导致震荡。" required={axis.level !== null} />
        </label>
      </div> : null}
      {dossier.knowledge.length < 6 ? <div className={styles.actions}>
        <input className={styles.input} style={{ flex: 1 }} aria-label="新增知识维度" maxLength={60} placeholder="添加一个与目标相关的知识点" value={concept} onChange={(event) => setConcept(event.target.value)} />
        <button type="button" className={styles.quiet} disabled={!concept.trim() || dossier.knowledge.some((item) => item.concept.toLowerCase() === concept.trim().toLowerCase())} onClick={() => {
          const index = dossier.knowledge.length;
          onChange({ ...dossier, knowledge: [...dossier.knowledge, { concept: concept.trim(), level: null, evidence: "" }] });
          setSelected(index); setConcept("");
        }}><Plus size={14} aria-hidden />添加</button>
      </div> : null}
      <p className={styles.hint}>最多添加 6 个知识点</p>
    </fieldset>}
  </section>;
}
