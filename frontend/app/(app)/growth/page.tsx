"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { GrowthEvidence } from "@/components/growth/GrowthEvidence";
import { GrowthSummary } from "@/components/growth/GrowthSummary";
import { GrowthCollection } from "@/components/growth/GrowthCollection";
import { GrowthJournal } from "@/components/growth/GrowthJournal";
import { useAuthSession } from "@/lib/authContext";
import { getGrowthWorkspace } from "@/lib/learner/api";
import { getSpaces } from "@/lib/spacesApi";
import type { GrowthWorkspace } from "@/lib/learner/types";
import type { LearningSpace } from "@/lib/goals/types";
import styles from "@/components/growth/GrowthDashboard.module.css";

export default function GrowthPage() {
  const { auth } = useAuthSession();
  return <GrowthContent key={`${auth.user.tenant_id}:${auth.user.user_id}`} token={auth.access_token} />;
}

function GrowthContent({ token }: { token: string }) {
  const [data, setData] = useState<GrowthWorkspace | null>(null);
  const [goals, setGoals] = useState<LearningSpace[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    Promise.allSettled([getGrowthWorkspace(token, controller.signal), getSpaces(token, controller.signal)]).then(([growth, spaces]) => {
      if (controller.signal.aborted) return;
      setData(growth.status === "fulfilled" ? growth.value : null);
      setGoals(spaces.status === "fulfilled" ? spaces.value : null);
      if ([growth, spaces].some((result) => result.status === "rejected")) setError("部分记录未能读取，请刷新重试。");
      setLoading(false);
    });
    return () => controller.abort();
  }, [token, revision]);
  return <section className={styles.page}>
    <header className={styles.header}><div className={styles.title}><h1>成长档案</h1><p>走过的路线，读过的资料，还有每一次新的理解。</p></div><div className={styles.actions}><Link href="/profile">学习画像<ArrowUpRight size={14} aria-hidden /></Link><button type="button" className={styles.iconButton} aria-label="刷新学习记录" disabled={loading} onClick={() => setRevision((value) => value + 1)}><RefreshCw size={14} aria-hidden /></button></div></header>
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {loading ? <div className={`${styles.card} ${styles.empty}`} aria-busy="true">正在加载学习记录…</div> : <div className={styles.grid}>
      {data ? <><GrowthSummary data={data} /><GrowthCollection data={data} /></> : <section className={`${styles.card} ${styles.wide} ${styles.empty}`}>学习积累暂时无法读取</section>}
      <GrowthEvidence activity={data?.activity ?? null} goals={goals} />
      {data ? <GrowthJournal data={data} goals={goals ?? []} /> : null}
    </div>}
  </section>;
}
