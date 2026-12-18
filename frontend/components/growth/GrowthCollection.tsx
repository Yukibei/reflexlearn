"use client";

import { useState } from "react";
import type { GrowthWorkspace } from "@/lib/learner/types";
import styles from "./GrowthDashboard.module.css";

const LABELS: Record<string, string> = { doc: "学习文档", official_doc: "官方文档", video: "视频", external_video: "视频", code: "代码实践", quiz: "练习", reading: "延伸阅读", mindmap: "知识导图" };
const COLORS = ["#303030", "#898989", "#b5b9bb", "#d4d7d8", "#e1e3e4"];

export function GrowthCollection({ data }: { data: GrowthWorkspace }) {
  const [active, setActive] = useState(0);
  const total = data.resource_count;
  const index = Math.min(active, Math.max(0, data.resource_kinds.length - 1));
  const selected = data.resource_kinds[index];
  let offset = 0;
  return <section className={`${styles.card} ${styles.collectionCard}`}>
    <header className={styles.head}><h2>学习的不同切面</h2><small>资料构成</small></header>
    <div className={styles.donutWrap}>
      <svg viewBox="0 0 260 260" role="img" aria-label={`共保存${total}份资料，${data.resource_kinds.map((item) => `${LABELS[item.kind] ?? item.kind}${item.count}份`).join("，")}`}>
        <circle cx="130" cy="130" r="98" fill="none" stroke="#ffffff20" strokeWidth="22" />
        {data.resource_kinds.map((item, itemIndex) => {
          const fraction = item.count / total;
          const start = offset; offset += fraction * 100;
          return <circle key={item.kind} cx="130" cy="130" r="98" pathLength="100" fill="none" stroke={index === itemIndex ? "#ffd85f" : COLORS[itemIndex % COLORS.length]} strokeWidth={index === itemIndex ? 27 : 22} strokeDasharray={`${Math.max(0, fraction * 100 - 1.4)} ${100 - Math.max(0, fraction * 100 - 1.4)}`} strokeDashoffset={-start} transform="rotate(-90 130 130)" />;
        })}
        <text x="130" y="127" textAnchor="middle" className={styles.donutNumber}>{selected?.count ?? 0}</text>
        <text x="130" y="155" textAnchor="middle" className={styles.donutLabel}>{selected ? LABELS[selected.kind] ?? selected.kind : "尚未保存资料"}</text>
      </svg>
      <div className={styles.donutLegend}>{data.resource_kinds.map((item, itemIndex) => <button key={item.kind} type="button" aria-pressed={index === itemIndex} onClick={() => setActive(itemIndex)} onMouseEnter={() => setActive(itemIndex)} onFocus={() => setActive(itemIndex)}><i style={{ background: index === itemIndex ? "#ffd85f" : COLORS[itemIndex % COLORS.length] }} /><span>{LABELS[item.kind] ?? item.kind}</span><strong>{item.count}</strong><small>{Math.round(item.count / total * 100)}%</small></button>)}</div>
    </div>
    <p className={styles.collectionNote}>共 {total} 份资料 · {data.studied_count} 份标记已学<br />让阅读、理解与动手练习交替发生。</p>
  </section>;
}
