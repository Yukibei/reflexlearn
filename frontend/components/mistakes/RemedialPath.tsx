"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ListPlus } from "lucide-react";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import { getSpaces, getSpaceDetail } from "@/lib/spacesApi";
import { getErrorMessage } from "@/lib/apiClient";
import { insertRemedialStep } from "@/lib/mistakes/api";
import type { LearningSpace, SpacePathStep } from "@/lib/types";
import type { ReviewProps } from "./MistakeReview";
import styles from "./MistakesWorkspace.module.css";

export function RemedialPath({ item, token, busy, onRun }: Omit<ReviewProps, "onDirty">) {
  const [expanded, setExpanded] = useState(false);
  const [goals, setGoals] = useState<LearningSpace[]>([]);
  const [goal, setGoal] = useState("");
  const [nodes, setNodes] = useState<SpacePathStep[]>([]);
  const [anchor, setAnchor] = useState("");
  const [stepId, setStepId] = useState(item.analysis.remedial_plan?.steps[0]?.task_id ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const plan = item.analysis.remedial_plan;
  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController(); setLoading(true); setError(""); setGoals([]); setGoal(""); setNodes([]); setAnchor("");
    getSpaces(token, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setGoals(data);
      setGoal(data.find((entry) => entry.space_id === item.analysis.origin.goal_id)?.space_id ?? data.find((entry) => entry.is_current)?.space_id ?? data[0]?.space_id ?? "");
    }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(getErrorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [expanded, token, item.analysis.origin.goal_id, version]);
  useEffect(() => {
    if (!expanded || !goal) return;
    const controller = new AbortController(); setLoading(true); setNodes([]); setAnchor(""); setError("");
    getSpaceDetail(token, goal, controller.signal).then((detail) => {
      if (controller.signal.aborted) return;
      const steps = detail.steps.filter((entry) => entry.item_id != null);
      setNodes(steps); setAnchor(String(steps.find((entry) => entry.mastery_status !== "done")?.item_id ?? steps[0]?.item_id ?? ""));
    }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(getErrorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [expanded, goal, token]);
  const linked = item.analysis.path_links.some((entry) => entry.goal_id === goal && entry.step_id === stepId);
  return <div className={styles.pathPanel}>
    {plan?.steps.length ? <><button type="button" className={styles.link} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}><ListPlus size={15} aria-hidden />{expanded ? "收起路径安排" : "把补救步骤安排到学习路径"}</button>
      {expanded ? <div className={styles.pathFields}>
        <p className={styles.hint}>选择一个步骤，插入到指定节点之后。相同步骤在同一目标中只添加一次。</p>
        <ResourceSelect label="要加入的补救步骤" value={stepId} onChange={setStepId} disabled={Boolean(busy)} options={plan.steps.map((step, index) => ({ value: step.task_id, label: `${index + 1}. ${step.objective}` }))} />
        <ResourceSelect label="选择学习目标" value={goal} onChange={(value) => { setGoal(value); setAnchor(""); setNodes([]); }} placeholder="选择学习目标" disabled={loading || Boolean(busy)} options={goals.map((entry) => ({ value: entry.space_id, label: entry.title }))} />
        <ResourceSelect label="插入到哪个节点之后" value={anchor} onChange={setAnchor} placeholder="插入到哪个节点之后" disabled={loading || !nodes.length || Boolean(busy)} options={nodes.map((entry) => ({ value: String(entry.item_id), label: `${entry.sequence}. ${entry.concept || entry.objective}` }))} />
        {loading ? <p className={styles.hint} role="status">正在读取目标与节点…</p> : error ? <p className={styles.error} role="alert">{error}<button className={styles.link} onClick={() => setVersion((value) => value + 1)}>重新读取</button></p> : !goals.length ? <p className={styles.hint}>还没有学习目标。<Link href="/spaces">先创建一个目标</Link></p> : !nodes.length ? <p className={styles.hint}>这个目标还没有路径节点。<Link href={`/spaces/${encodeURIComponent(goal)}`}>前往安排路径</Link></p> : null}
        <button type="button" className={styles.secondary} disabled={Boolean(busy) || loading || Boolean(error) || !anchor || !stepId || linked} onClick={() => void onRun("path", () => insertRemedialStep(token, item.mistake_id, Number(anchor), stepId), "选定步骤已加入学习路径。")}>{linked ? "该步骤已在此目标中" : busy === "path" ? "正在添加…" : "添加选定步骤"}</button>
      </div> : null}</> : null}
    {item.analysis.path_links.length ? <div className={styles.pathLinks}><p className={styles.hint}>已安排到学习路径</p>{item.analysis.path_links.map((entry) => <Link key={entry.item_id} href={`/spaces/${encodeURIComponent(entry.goal_id)}#path-item-${entry.item_id}`}>{entry.title}<ArrowUpRight size={13} aria-hidden /></Link>)}</div> : null}
  </div>;
}
