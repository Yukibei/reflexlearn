"use client";

import Link from "next/link";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { TodayGoalSelect } from "@/components/today/overview/TodayGoalSelect";
import type { LearningSpace, SpaceDetail } from "@/lib/types";
import styles from "./PlanWorkspace.module.css";

interface Props {
  goals: LearningSpace[];
  goalId: string;
  detail: SpaceDetail | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onRefresh: () => void;
}

export function PlanHeader({ goals, goalId, detail, busy, onSelect, onRefresh }: Props) {
  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <h1>学习路径</h1>
        <div className={styles.headerTools}>
          {detail && <Link className={styles.textLink} href={`/spaces/${encodeURIComponent(detail.space_id)}`}>目标详情 <ArrowUpRight size={14} aria-hidden /></Link>}
          {goals.length ? <div className={styles.goalSelect}>
            <TodayGoalSelect goals={goals} value={goalId} busy={busy} onSelect={onSelect} />
          </div> : null}
          <button type="button" onClick={onRefresh} disabled={busy} className={styles.iconButton} aria-label="刷新学习路线" title="刷新学习路线"><RefreshCw size={16} className={busy ? "animate-spin" : ""} aria-hidden /></button>
        </div>
      </div>
    </header>
  );
}
