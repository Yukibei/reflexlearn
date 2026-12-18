import Link from "next/link";
import { ArrowUpRight, CalendarDays, BookOpen } from "lucide-react";
import { FORMATS, type Dossier } from "@/lib/learner/types";
import { LANGUAGE_PREFERENCES, RESOURCE_SOURCES } from "@/lib/resources/discoveryFilters";
import type { LearningSpace } from "@/lib/goals/types";
import styles from "@/components/learner/LearnerWorkspace.module.css";

export function ProfileArrangement({ dossier, space }: { dossier: Dossier; space: LearningSpace | null }) {
  const minutes = dossier.preferences.weekly_minutes;
  const { formats, language, preferred_sources, note } = dossier.preferences;
  const platforms = preferred_sources.map((source) => RESOURCE_SOURCES.find((item) => item.value === source)?.label).filter(Boolean);
  return <div className={styles.arrangement}>
    <Link className={styles.profileGoal} href={`/spaces/${encodeURIComponent(dossier.goal_id)}`}>
      {dossier.goal}<ArrowUpRight size={18} aria-hidden />
    </Link>
    <div className={styles.timeBudget}>
      <CalendarDays size={18} aria-hidden />每周学习
      <strong>{minutes === null ? "待安排" : Number((minutes / 60).toFixed(2))}</strong>
      {minutes !== null && "小时"}
    </div>
    <dl className={styles.preferences}>
      <div><dt>资料形式</dt><dd>{formats.length ? formats.map((format) => FORMATS.find((item) => item.value === format)?.label ?? format).join("、") : "不限"}</dd></div>
      <div><dt>语言与平台</dt><dd>{LANGUAGE_PREFERENCES.find((item) => item.value === (language ?? "zh"))?.label} · {platforms.join("、") || "不限平台"}</dd></div>
      {note && <div className={styles.schedule}><dt>学习时段与偏好</dt><dd>{note}</dd></div>}
    </dl>
    {space && <div className={styles.routeContext}>
      <BookOpen size={17} aria-hidden />
      <div>{space.node_count ? `已完成 ${space.done_count} / ${space.node_count} 个节点` : "路径待规划"} · {space.resource_count} 份资料
        {space.current_node && <p>{space.current_node}</p>}
      </div>
    </div>}
    <div className={styles.actions}>
      <Link className={styles.quiet} href="/chat?action=profile">与导师梳理基础<ArrowUpRight size={13} aria-hidden /></Link>
      {dossier.version > 0 && dossier.saved_at && <span className={styles.hint}>确认于 {new Date(dossier.saved_at).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })}</span>}
    </div>
  </div>;
}
