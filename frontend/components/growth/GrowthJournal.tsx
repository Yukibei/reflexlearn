import Link from "next/link";
import { ArrowUpRight, BookOpen, Check, Flag, ScanLine } from "lucide-react";
import type { GrowthWorkspace } from "@/lib/learner/types";
import type { LearningSpace } from "@/lib/goals/types";
import styles from "./GrowthDashboard.module.css";

const KINDS = { goal: { label: "目标", icon: Flag }, resource: { label: "资料", icon: BookOpen }, node: { label: "学习反馈", icon: Check }, profile: { label: "画像", icon: ScanLine } };

export function GrowthJournal({ data, goals }: { data: GrowthWorkspace; goals: LearningSpace[] }) {
  const current = goals.find((goal) => goal.is_current);
  const completed = goals.reduce((sum, goal) => sum + goal.done_count, 0);
  return <section className={`${styles.card} ${styles.journalCard}`}>
    <header className={styles.head}><h2>成长有迹可循</h2><small>最近 {data.events.length} 条记录</small></header>
    <div className={styles.journalLayout}>
      <aside className={styles.journalIntro}><span className={styles.kicker}>正在走的这一段</span><h3>{data.goal || "从一个想学的目标开始"}</h3><p>{current?.current_node ? `下一站 · ${current.current_node}` : "每一个目标，都从一次主动探索开始。"}</p><div className={styles.journalStats}><div><strong>{completed}</strong><span>已完成节点</span></div><div><strong>{data.note_count}</strong><span>有笔记的资料</span></div></div><p>把学过的内容、完成时的感受和遇到的困难留在这里，回看时才知道自己走过了什么。</p><Link href={current ? `/spaces/${encodeURIComponent(current.space_id)}` : "/spaces"}>继续学习<ArrowUpRight size={14} aria-hidden /></Link></aside>
      <div className={styles.eventList} tabIndex={0} role="region" aria-label="成长记录，可上下滚动">
        {data.events.length ? data.events.map((event) => {
          const kind = KINDS[event.kind as keyof typeof KINDS] ?? KINDS.resource;
          const Icon = kind.icon;
          return <Link key={event.event_id} href={event.href} className={styles.event}><span className={styles.eventIcon} data-kind={event.kind}><Icon size={15} aria-hidden /></span><div className={styles.eventContent}><div className={styles.eventMeta}><span>{kind.label}</span><time dateTime={event.recorded_at}>{new Date(event.recorded_at).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai" })}</time></div><h3>{event.title}</h3><p>{event.detail}</p></div><ArrowUpRight size={13} aria-hidden /></Link>;
        }) : <div className={styles.empty}>保存资料或完成节点后，这里会留下你的记录。</div>}
      </div>
    </div>
  </section>;
}
