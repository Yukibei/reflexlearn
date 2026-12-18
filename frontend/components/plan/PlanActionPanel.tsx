"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { NodeFeedback } from "@/components/spaces/nodes/NodeFeedback";
import type { SpacePathStep } from "@/lib/types";
import styles from "./PlanWorkspace.module.css";

interface Props {
  step: SpacePathStep;
  goalId: string;
  token: string;
  onChanged: () => void;
}

export function PlanActionPanel({ step, goalId, token, onChanged }: Props) {
  return (
    <div className={styles.feedback}>
      <NodeFeedback key={`${step.item_id}-${step.mastery_status}`} step={step} token={token} onChanged={onChanged} />
      {!step.item_id ? <p className={styles.muted}>这个节点尚无可写入的记录，请先在目标中完善路径。</p> : null}
      <Link className={styles.textLink} href={`/spaces/${encodeURIComponent(goalId)}#path-item-${step.item_id ?? ""}`}>管理阶段与资料 <ArrowUpRight size={13} aria-hidden /></Link>
    </div>
  );
}
