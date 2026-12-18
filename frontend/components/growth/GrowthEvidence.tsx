"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { LearningSpace } from "@/lib/goals/types";
import type { ActivityDay } from "@/lib/learner/types";
import styles from "./GrowthDashboard.module.css";

export function GrowthEvidence({ activity, goals }: { activity: ActivityDay[] | null; goals: LearningSpace[] | null }) {
  const [selected, setSelected] = useState<number | null>(null);
  const index = Math.min(selected ?? (activity?.length ?? 1) - 1, (activity?.length ?? 1) - 1);
  const current = activity?.[index];
  const max = Math.max(1, ...(activity?.map((day) => day.attempts) ?? []));
  const total = activity?.reduce((sum, day) => sum + day.attempts, 0) ?? 0;
  return <>
    <section className={`${styles.card} ${styles.activityCard}`}>
      <header className={styles.head}><h2>练习留下的痕迹</h2><Link href="/mistakes">错题本<ArrowUpRight size={12} aria-hidden /></Link></header>
      {activity ? <><div className={styles.activityTop}><span className={styles.activityTotal}><strong>{total}</strong>次重做<span> / 近14天</span></span><span className={styles.tooltip} aria-live="polite">{current ? `${current.day.slice(5).replace("-", "/")} · ${current.attempts}次` : "暂无记录"}</span></div>
        <div className={styles.bars} aria-label="最近十四天保存的错题重做次数">{activity.map((day, dayIndex) => <button key={day.day} type="button" className={styles.barButton} aria-pressed={index === dayIndex} aria-label={`${day.day}，${day.attempts}次重做`} onMouseEnter={() => setSelected(dayIndex)} onFocus={() => setSelected(dayIndex)} onClick={() => setSelected(dayIndex)}>
          <span className={styles.bar} style={{ height: `${Math.max(2, day.attempts / max * 84)}%` }} /><span>{dayIndex % 2 === 0 || dayIndex === activity.length - 1 ? day.day.slice(8) : "·"}</span>
        </button>)}</div><div className={styles.footnote}><span>账户范围 · 北京时间</span><span>重做保存次数</span></div><p className={styles.description}>{total ? "每一次重新尝试，都是对薄弱处的一次回应。" : "重做错题并保存解答后，这里会记录每天的练习节奏。"}</p></> : <div className={styles.empty}>重做记录暂时无法读取</div>}
    </section>
    <section className={`${styles.card} ${styles.routesCard}`}>
      <header className={styles.head}><h2>路线慢慢被点亮</h2><Link href="/spaces">全部目标<ArrowUpRight size={12} aria-hidden /></Link></header>
      {goals === null ? <div className={styles.empty}>路线记录暂时无法读取</div> : !goals.length ? <div className={styles.empty}><p>从第一个学习目标开始</p><Link href="/spaces">创建目标 ↗</Link></div> : <div className={styles.routes} tabIndex={0} role="region" aria-label="全部路线进度，可上下滚动">{[...goals].sort((a, b) => Number(b.is_current) - Number(a.is_current)).map((goal) => {
        const ratio = goal.node_count ? goal.done_count / goal.node_count : 0;
        const content = <><div className={styles.routeTitle}><span>{goal.is_current ? <i aria-hidden /> : null}{goal.title}</span><small>{goal.done_count} / {goal.node_count} 节点</small></div><div className={styles.battery} role="meter" aria-label={`${goal.title}路线完成`} aria-valuemin={0} aria-valuemax={goal.node_count || 1} aria-valuenow={goal.done_count}>{Array.from({ length: 32 }, (_, slot) => <span key={slot} data-filled={slot < Math.round(ratio * 32)} />)}</div></>;
        return <Link key={goal.space_id} className={styles.route} data-current={goal.is_current} href={`/spaces/${encodeURIComponent(goal.space_id)}`}>{content}<p className={styles.routeDetail}>{goal.node_count ? goal.current_node ? `下一站 · ${goal.current_node}` : "已走完这条路线" : "目标已建立，待安排学习路线"}<span>{goal.resource_count} 份资料</span></p></Link>;
      })}</div>}
      {goals?.length ? <div className={styles.footnote} style={{ marginTop: 12 }}><span><i style={{ display: "inline-block", width: 5, height: 5, marginRight: 5, borderRadius: "50%", background: "#ffd85f" }} />当前主线</span><span>{goals.length} 个目标 · 区域内上下滚动</span></div> : null}
    </section>
  </>;
}
