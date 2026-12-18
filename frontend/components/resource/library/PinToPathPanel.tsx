"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Route } from "lucide-react";
import { getSpaces, getSpaceDetail } from "@/lib/spacesApi";
import { addNodeMaterial } from "@/lib/goals/nodeApi";
import { getErrorMessage } from "@/lib/apiClient";
import type { LearningSpace, SpacePathStep } from "@/lib/types";
import { ResourceSelect } from "./ResourceSelect";
import styles from "./ResourceLibrary.module.css";

export function PinToPathPanel({ token, resourceId }: { token: string; resourceId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [goals, setGoals] = useState<LearningSpace[]>([]);
  const [goalId, setGoalId] = useState("");
  const [steps, setSteps] = useState<SpacePathStep[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [linked, setLinked] = useState<number[]>([]);
  const [loadingGoals, setLoadingGoals] = useState(false);
  const [loadingNodes, setLoadingNodes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    setLoadingGoals(true); setError("");
    getSpaces(token, controller.signal).then((items) => {
      if (controller.signal.aborted) return;
      setGoals(items);
      setGoalId((current) => items.some((goal) => goal.space_id === current) ? current : (items.find((goal) => goal.is_current) ?? items[0])?.space_id ?? "");
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setLoadingGoals(false); });
    return () => controller.abort();
  }, [expanded, token, retry]);

  useEffect(() => {
    if (!expanded || !goalId) return;
    const controller = new AbortController();
    setLoadingNodes(true); setSteps([]); setSelected(null); setLinked([]); setError("");
    getSpaceDetail(token, goalId, controller.signal).then((detail) => {
      if (controller.signal.aborted) return;
      const nodes = detail.steps.filter((step) => step.item_id != null);
      setSteps(nodes); setSelected(nodes[0]?.item_id ?? null);
      setLinked(nodes.filter((step) => step.resources.some((item) => item.resource_id === resourceId)).map((step) => step.item_id!));
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setLoadingNodes(false); });
    return () => controller.abort();
  }, [expanded, token, goalId, resourceId, retry]);

  const attach = async () => {
    if (selected === null || linked.includes(selected)) return;
    setSaving(true); setError("");
    try {
      await addNodeMaterial(token, selected, { resource_id: resourceId });
      setLinked((current) => [...current, selected]);
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };
  const busy = loadingGoals || loadingNodes || saving;
  const alreadyLinked = selected !== null && linked.includes(selected);

  return (
    <div className={styles.form}>
      <button type="button" className={styles.textLink} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} disabled={saving}>
        <Route size={15} aria-hidden /> {expanded ? "收起路径关联" : "关联到学习节点"}
      </button>
      {expanded ? <div className={styles.form}>
        <p className={styles.hint}>选择需要这份资料的目标与节点；同一份资料可以支持多个节点。</p>
        {error ? <p role="alert" className={styles.hint}>{error} <button type="button" disabled={busy} onClick={() => setRetry((value) => value + 1)}>重新读取</button></p> : null}
        {loadingGoals ? <p className={styles.hint}>正在读取目标…</p> : goals.length ? <>
          <div className={styles.fields}>
            <label className={styles.field}>学习目标<ResourceSelect label="学习目标" value={goalId} onChange={setGoalId} disabled={busy} options={goals.map((goal) => ({ value: goal.space_id, label: goal.title }))} /></label>
            <label className={styles.field}>学习节点<ResourceSelect label="学习节点" value={selected === null ? "" : String(selected)} onChange={(value) => setSelected(Number(value))} disabled={busy || !steps.length} placeholder={loadingNodes ? "正在读取节点…" : "该目标暂无路径节点"} options={steps.map((step) => ({ value: String(step.item_id), label: `${step.sequence}. ${step.concept || step.objective || step.task_ref}${linked.includes(step.item_id!) ? " · 已关联" : ""}` }))} /></label>
          </div>
          <div className={styles.actions}><button type="button" className={styles.secondary} onClick={() => void attach()} disabled={busy || selected === null || alreadyLinked}>{alreadyLinked ? <Check size={14} aria-hidden /> : null}{saving ? "正在关联…" : alreadyLinked ? "已关联此节点" : "加入节点资料"}</button>{selected !== null ? <Link className={styles.textLink} href={`/spaces/${encodeURIComponent(goalId)}#path-item-${selected}`}>进入该节点 →</Link> : null}</div>
        </> : !error ? <p className={styles.hint}>还没有学习目标，先去<Link href="/spaces" className={styles.textLink}>创建目标与路径 →</Link></p> : null}
      </div> : null}
    </div>
  );
}
