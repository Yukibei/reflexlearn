"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpenText, Code2, Play } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { NodeDiscovery } from "@/components/spaces/nodes/NodeDiscovery";
import { SpaceResourceRow } from "@/components/spaces/detail/SpaceResourceRow";
import type { SpacePathResource } from "@/lib/types";
import styles from "./PlanWorkspace.module.css";

const GROUPS = [
  { id: "reading", label: "阅读与文档", icon: BookOpenText },
  { id: "video", label: "视频课程", icon: Play },
  { id: "practice", label: "练习与代码", icon: Code2 },
] as const;
type MaterialGroup = typeof GROUPS[number]["id"];

function groupFor(type: string): MaterialGroup {
  if (type === "video" || type === "external_video") return "video";
  if (type === "quiz" || type === "code") return "practice";
  return "reading";
}

export function PlanMaterials({ resources, goalId, itemId, concept, active, onChanged, onFeedback }: {
  resources: SpacePathResource[];
  goalId: string;
  itemId?: number | null;
  concept: string;
  active: boolean;
  onChanged: () => void;
  onFeedback: () => void;
}) {
  const { auth } = useAuthSession();
  const [filter, setFilter] = useState<MaterialGroup | "all">("all");
  return (
    <section>
      {resources.length ? <>
        <div className={styles.materialFilters} aria-label="筛选资料类型">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>全部 <span>{resources.length}</span></button>
          {GROUPS.map(({ id, label, icon: Icon }) => {
            const count = resources.filter((resource) => groupFor(resource.type) === id).length;
            if (!count && filter !== id) return null;
            return <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}><Icon size={16} aria-hidden />{label}<span>{count}</span></button>;
          })}
        </div>
        {filter !== "all" && !resources.some((resource) => groupFor(resource.type) === filter) ? <p className={styles.muted}>暂无此类资料</p> : null}
        <div className={styles.materialList}>
          {resources.map((resource) => (
            <div key={resource.resource_id} className={styles.materialEntry} hidden={filter !== "all" && filter !== groupFor(resource.type)}>
              <SpaceResourceRow resource={resource} context="step" onChanged={onChanged} />
            </div>
          ))}
        </div>
      </> : <div className={styles.materialEmpty}>
        <BookOpenText size={16} strokeWidth={1.5} aria-hidden />
        <h3>暂无关联资料</h3>
        <Link href={`/spaces/${encodeURIComponent(goalId)}#path-item-${itemId ?? ""}`}>到目标中整理资料 <ArrowUpRight size={15} aria-hidden /></Link>
      </div>}
      {itemId ? <NodeDiscovery key={itemId} itemId={itemId} goal="" concept={concept} token={auth.access_token} autoDiscover={active} onChanged={onChanged} /> : null}
      <div className={styles.materialFoot}>
        <button type="button" className={styles.primary} onClick={onFeedback}>记录学习反馈 <ArrowRight size={16} aria-hidden /></button>
      </div>
    </section>
  );
}
