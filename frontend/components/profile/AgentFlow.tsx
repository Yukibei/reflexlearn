import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { AgentReceipt, Dossier } from "@/lib/learner/types";
import styles from "@/components/learner/LearnerWorkspace.module.css";

const NODE_LABELS: Record<string, string> = { profile: "画像分析", recall: "资料推荐", planner: "任务规划", generate_resource: "资源生成", pipeline: "资源流水线", critic: "质量复核", gate: "验收", assemble: "资源汇总", path_plan: "路线保存" };

export function AgentFlow({ dossier, receipts, dirty, children }: {
  dossier: Dossier; receipts: AgentReceipt[]; dirty: boolean; children: React.ReactNode;
}) {
  return <section className={`${styles.card} ${styles.dark}`}>
    <header className={styles.cardHead}><h2>学习计划</h2>{dossier.version > 0 && !dirty ? <Link className={styles.button} href={`/chat?action=path&goal=${encodeURIComponent(dossier.goal_id)}`}>制定学习计划<ArrowUpRight size={14} aria-hidden /></Link> : <span className={styles.pill}>先保存并确认画像</span>}</header>
    <details className={styles.receipt}><summary>画像使用记录 · {receipts.length ? `最近 ${receipts.length} 次读取` : "暂无记录"}</summary>
      {receipts.map((receipt) => <p key={receipt.run_id}>读取画像 v{receipt.version} · {new Date(receipt.created_at).toLocaleString("zh-CN")}<br />{receipt.nodes.length ? receipt.nodes.map((node) => NODE_LABELS[node] ?? node).join(" → ") : "已记录画像读取，暂无后续节点记录"}</p>)}
    </details>
    {children}
  </section>;
}
