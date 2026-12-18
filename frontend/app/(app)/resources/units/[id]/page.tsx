"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getErrorMessage } from "@/lib/apiClient";
import { useAuthSession } from "@/lib/authContext";
import { getUnitDetail, type UnitDetail } from "@/lib/resourceLibraryApi";
import { LessonContent } from "@/components/resource/curriculum/LessonContent";
import { SaveStudyLink } from "@/components/resource/curriculum/SaveStudyLink";
import { ResourceCatalogCard } from "@/components/resource/library/ResourceCatalogCard";
import styles from "@/components/resource/curriculum/curriculum.module.css";
import libraryStyles from "@/components/resource/library/ResourceLibrary.module.css";

export default function ResourceUnitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { auth } = useAuthSession();
  const [detail, setDetail] = useState<UnitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setDetail(null); setLoading(true); setError("");
    getUnitDetail(auth.access_token, id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setDetail(result);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, auth.access_token]);

  const renderLessons = (kind: "doc" | "quiz") => detail?.resources.filter((item) => item.source_kind === "internal" && item.type === kind).map((item) => {
    const lesson = detail.lessons.find((entry) => entry.resource_id === item.resource_id);
    return <article key={item.resource_id} className={styles.reading}>
      <header><h3>{item.title}</h3><SaveStudyLink token={auth.access_token} catalogId={item.catalog_id} /></header>
      {lesson?.content ? <LessonContent content={lesson.content} /> : <p className={styles.muted}>正文暂未提供，请稍后重试。</p>}
    </article>;
  });

  return (
    <section className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="面包屑"><Link href="/resources"><ArrowLeft size={14} aria-hidden /> 资源库</Link>{detail ? <Link href={`/resources/topics/${detail.unit.topic_id}`}>/ 返回专题</Link> : null}<span>/ 学习单元</span></nav>
      {loading ? <div className={`ws-skeleton ${libraryStyles.skeleton}`} /> : error || !detail ? <p role="alert">{error || "这个学习单元暂时无法读取。"}</p> : <>
        <header className={styles.hero}><p className={styles.eyebrow}>学习单元 · {detail.unit.level} · {detail.resources.length} 份资料</p><h1>{detail.unit.title}</h1><p>{detail.unit.summary}</p></header>
        <nav className={styles.nav} aria-label="本页目录"><a href="#goals">目标与先修</a><a href="#guide">知识卡</a><a href="#references">外部参考</a><a href="#practice">动手练习</a><a href="#evidence">学习记录</a><Link href={`/resources?q=${encodeURIComponent(detail.unit.title)}#resource-results`}>查找相关学习资料</Link></nav>
        <section id="goals" className={styles.section}><h2>这一单元要学会什么</h2><ul className={styles.outcomes}>{detail.unit.outcomes.map((outcome) => <li key={outcome}>{outcome}</li>)}</ul><div className={styles.prerequisites}><span>建议先修：</span>{detail.prerequisites.length ? detail.prerequisites.map((unit) => <Link key={unit.unit_id} href={`/resources/units/${unit.unit_id}`}>{unit.title}</Link>) : <span>可从本单元开始；不熟悉的术语可结合外部入门资料补充。</span>}</div></section>
        <section id="guide" className={styles.section}><h2>先读知识卡</h2>{renderLessons("doc")}</section>
        <section id="references" className={styles.section}><h2>再看外部参考</h2><p className={styles.intro}>按需要深入阅读，不要求逐份学完。先看对应章节，再按疑问查阅补充材料。</p><div className={libraryStyles.grid}>{detail.resources.filter((item) => item.source_kind !== "internal").map((item) => <ResourceCatalogCard key={item.resource_id} item={item} />)}</div></section>
        <section id="practice" className={styles.section}><h2>用练习检查理解</h2><p className={styles.intro}>先独立尝试，再展开参考。本站暂不运行代码或自动评分。</p>{renderLessons("quiz")}</section>
        <section id="evidence" className={styles.evidence}><h2>留下可回看的学习记录</h2><p>{detail.unit.evidence}</p><p>保存上方知识卡或练习后，可在个人学习页记录结果、疑问和下一步，并关联到已有路线节点。节点反馈仍在路径页提交；阅读或保存不会自动标记完成。</p><div className={libraryStyles.actions}><Link className={libraryStyles.textLink} href="/resources?view=mine">查看我的资源</Link><Link className={libraryStyles.textLink} href="/plan">回到学习路径</Link><Link className={libraryStyles.textLink} href={`/chat?action=practice&topic=${encodeURIComponent(detail.unit.title)}`}>请导师检查理解</Link></div></section>
      </>}
    </section>
  );
}
