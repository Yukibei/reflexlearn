"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getErrorMessage } from "@/lib/apiClient";
import { useAuthSession } from "@/lib/authContext";
import { getLibrary, type LibraryOverview } from "@/lib/resourceLibraryApi";
import { UnitList } from "@/components/resource/curriculum/UnitList";
import { ResourceCatalogCard } from "@/components/resource/library/ResourceCatalogCard";
import { groupTopicResources } from "@/components/resource/topics/topicCatalog";
import styles from "@/components/resource/curriculum/curriculum.module.css";
import libraryStyles from "@/components/resource/library/ResourceLibrary.module.css";

export default function ResourceTopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { auth } = useAuthSession();
  const [data, setData] = useState<LibraryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setLoading(true); setError("");
    getLibrary(auth.access_token, controller.signal).then((result) => {
      if (!controller.signal.aborted) setData(result);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, auth.access_token]);

  const group = data ? groupTopicResources(data.topics, data.catalog).find(({ topic }) => topic.topic_id === id) : undefined;
  const units = data?.units.filter((unit) => unit.topic_id === id) ?? [];
  return (
    <section className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="面包屑"><Link href="/resources"><ArrowLeft size={14} aria-hidden /> 资源库</Link><span>/ 专题导学</span></nav>
      {loading ? <div className={`ws-skeleton ${libraryStyles.skeleton}`} /> : error ? <p role="alert">{error}</p> : !group || !data ? <p>没有找到这个专题，请返回资源库选择。</p> : <>
        <header className={styles.hero}><p className={styles.eyebrow}>专题导学 · {units.length} 个单元 · {group.items.length} 份资料</p><h1>{group.topic.title}</h1><p>{group.topic.description} 从单元开始可以按顺序学习，也可以直接选取需要的参考资料。</p></header>
        <nav className={styles.nav} aria-label="本页目录"><a href="#units">学习顺序</a><a href="#originals">站内知识卡与练习</a><a href="#references">外部参考</a><Link href={`/resources?q=${encodeURIComponent(group.topic.title)}#resource-results`}>查找相关学习资料</Link></nav>
        <section id="units" className={styles.section}><h2>学习顺序</h2><p className={styles.intro}>先修是阅读建议；已有相关基础时可以直接进入。每个单元会说明学习目标和需要留下的记录。</p><UnitList units={units} allUnits={data.units} topics={data.topics} /></section>
        <section id="originals" className={styles.section}><h2>站内知识卡与练习</h2><p className={styles.intro}>可直接阅读，保存后进入个人学习页写笔记、记录练习和关联路线节点。</p><div className={libraryStyles.grid}>{group.items.filter((item) => item.source_kind === "internal").map((item) => <ResourceCatalogCard key={item.resource_id} item={item} />)}</div></section>
        <section id="references" className={styles.section}><h2>外部参考</h2><p className={styles.intro}>官方课程、文档与原作者文章。保留出处和适用范围，在原平台阅读或观看。</p><div className={libraryStyles.grid}>{group.items.filter((item) => item.source_kind !== "internal").map((item) => <ResourceCatalogCard key={item.resource_id} item={item} />)}</div></section>
        {data.degraded.length ? <p className={styles.muted}>专题目录可读，个人保存状态暂未同步。</p> : null}
      </>}
    </section>
  );
}
