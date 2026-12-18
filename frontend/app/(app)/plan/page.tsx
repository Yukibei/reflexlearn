"use client";

import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import { ArrowRight, RefreshCw, Route } from "lucide-react";
import { PlanHeader } from "@/components/plan/PlanHeader";
import { PlanTimeline } from "@/components/plan/PlanTimeline";
import { PlanNodeDetail } from "@/components/plan/PlanNodeDetail";
import { usePlanWorkspace } from "@/components/plan/usePlanWorkspace";
import styles from "@/components/plan/PlanWorkspace.module.css";
import { useAuthSession } from "@/lib/authContext";

export default function PlanPage() {
  const { auth } = useAuthSession();
  const plan = usePlanWorkspace(auth.access_token);
  const { detail, selectedIndex, currentIndex } = plan;
  const selected = detail?.steps[selectedIndex];

  return (
    <section className={styles.page} aria-label="学习路径工作台">
      <PlanHeader
        goals={plan.goals} goalId={plan.goalId} detail={detail}
        busy={plan.loading || plan.switching}
        onSelect={plan.selectGoal} onRefresh={plan.reload}
      />
      {plan.switchError ? <p className={styles.error} role="alert">{plan.switchError}</p> : null}
      {plan.loading || plan.switching ? (
        <div className={styles.workspace} aria-busy="true" aria-label="正在读取学习路线">
          <div className={styles.skeletonRail}>
            <div className="ws-skeleton h-20" />
            <div className="ws-skeleton h-20" />
          </div>
          <div className={styles.skeletonDetail}>
            <div className="ws-skeleton h-8 w-24" />
            <div className="ws-skeleton h-14 w-3/4" />
            <div className="ws-skeleton mt-8 h-48" />
          </div>
        </div>
      ) : plan.error ? (
        <div className={styles.empty} role="alert">
          <RefreshCw size={16} strokeWidth={1.4} aria-hidden />
          <h2>学习路线暂时无法读取</h2>
          <p>{plan.error}</p>
          <button type="button" className={styles.primary} onClick={plan.reload}>重新读取 <RefreshCw size={15} aria-hidden /></button>
        </div>
      ) : !detail || !detail.steps.length ? (
        <div className={styles.empty}>
          <Route size={16} strokeWidth={1.3} aria-hidden />
          <h2>{detail ? "待规划学习路径" : "暂无学习目标"}</h2>
          <Link className={styles.primary} href={detail ? "/chat?action=path" : "/spaces?create=1"}>
            {detail ? "与导师规划路线" : "创建学习目标"} <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      ) : selected ? (
        <div className={styles.workspace}>
          <PlanTimeline steps={detail.steps} selectedIndex={selectedIndex} currentIndex={currentIndex} onSelect={plan.selectStep} />
          <div id="plan-reading" className={styles.reading}>
            <AnimatePresence mode="wait" initial={false} custom={plan.direction}>
              <PlanNodeDetail
                key={`${detail.space_id}-${selected.item_id ?? selected.sequence}`}
                step={selected} steps={detail.steps} index={selectedIndex}
                direction={plan.direction}
                goalId={detail.space_id} token={auth.access_token}
                onSelect={plan.selectStep} onChanged={plan.refreshDetail}
              />
            </AnimatePresence>
          </div>
        </div>
      ) : null}
    </section>
  );
}
