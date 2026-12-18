"use client";

import { useState } from "react";
import { GrowthTrendChart } from "./GrowthTrendChart";
import type { GrowthWorkspace } from "@/lib/learner/types";
import styles from "./GrowthDashboard.module.css";

export function GrowthSummary({ data }: { data: GrowthWorkspace }) {
  const [mode, setMode] = useState<"collection" | "rating">("collection");
  const collection = mode === "collection";
  const points = collection
    ? data.collection.map((item) => ({ id: item.day, recorded_at: item.day, value: item.total, label: "已保存资料" }))
    : data.points.filter((item) => item.level !== null).map((item) => ({ id: String(item.version), recorded_at: item.recorded_at, value: item.level!, label: `第 ${item.version} 次确认` }));
  return <section className={`${styles.card} ${styles.trendCard}`}>
    <header className={styles.head}><h2>积累的轨迹</h2><div className={styles.switch} aria-label="趋势内容"><button type="button" aria-pressed={collection} onClick={() => setMode("collection")}>资料积累</button><button type="button" aria-pressed={!collection} onClick={() => setMode("rating")}>知识自评</button></div></header>
    <GrowthTrendChart key={mode} points={points} unit={collection ? "份资料" : "/ 4 自评"} ceiling={collection ? undefined : 4} emptyText={collection ? "保存资料后，这里会留下积累的轨迹" : "确认两次知识自评后，在这里回看变化"} />
    <div className={styles.footnote}><span>{collection ? "近30天 · 账户资料积累" : `当前目标 · ${data.compared_concepts.length} 个共同维度`}</span><span>{collection ? `${data.studied_count} 份已学 · ${data.note_count} 份有笔记` : "自评记录，不等同测验成绩"}</span></div>
    <p className={styles.description}>{collection ? "保存的资料、写下的笔记，都会成为下一次学习的起点。" : data.goal || "先选择学习目标，再记录自己的基础。"}</p>
  </section>;
}
