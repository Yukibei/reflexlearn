"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, Users } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getManagementOverview } from "@/lib/management/api";
import type { ManagementOverview as Overview } from "@/lib/management/types";
import { ContentDesk } from "./resources/ContentDesk";
import shared from "./Management.module.css";
import styles from "./Overview.module.css";

const LABELS: Record<string, string> = {
  doc: "学习文档", quiz: "练习", code: "代码", reading: "延伸阅读",
  external_video: "视频", blog: "博客", official_doc: "官方文档", mindmap: "知识导图", oer: "公开课程",
};

export function ManagementOverview() {
  const { auth } = useAuthSession();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [active, setActive] = useState(13);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    getManagementOverview(auth.access_token, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch(() => { if (!controller.signal.aborted) { setData(null); setError("管理数据暂时无法读取，请稍后重试。"); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth.access_token, revision]);

  const value = (n: number | undefined) => loading || !data ? "—" : n;
  const kinds = Object.entries(data?.resources_by_type ?? {}).sort((a, b) => b[1] - a[1]);
  const maximum = Math.max(1, ...(data?.registrations.map((item) => item.count) ?? []));
  const selected = data?.registrations[active];
  const newUsers = data?.registrations.reduce((sum, item) => sum + item.count, 0);
  return <section className={shared.page}>
    <header className={shared.pageHeader}>
      <div><p className={shared.eyebrow}>工作空间 / 概览</p><h1>管理概览</h1><p>先处理内容发布，再查看学习与账号动态。</p></div>
      <button type="button" className={shared.iconButton} disabled={loading} onClick={() => setRevision((v) => v + 1)} aria-label="刷新管理数据"><RefreshCw size={15} aria-hidden /></button>
    </header>
    {error ? <p className={shared.message} role="alert">{error}</p> : null}
    <ContentDesk data={data} loading={loading} />
    <section className={styles.activityStrip} aria-label="学习活动摘要" aria-busy={loading}>
      {[{ label: "学习账号", n: data?.learner_count, unit: "人", note: "不含管理员" },
        { label: "学习目标", n: data?.goal_count, unit: "个", note: "已建立的目标" },
        { label: "个人保存", n: data?.resource_count, unit: "份", note: "学习者的资料积累" },
      ].map((item) => <div key={item.label}><span>{item.label}</span><p><strong>{value(item.n)}</strong><small>{item.unit}</small></p><small>{loading ? "正在加载" : item.note}</small></div>)}
    </section>
    <div className={styles.charts}>
      <section className={styles.paper}>
        <header className={shared.cardHead}><div><h2>学习者的加入</h2><p>近 14 天新增账号</p></div><Link href="/admin/users" className={shared.textLink}>用户管理<ArrowUpRight size={13} aria-hidden /></Link></header>
        <div className={styles.chartSummary}><strong>{value(newUsers)}</strong><span>位新学习者</span><span className={styles.tooltip}>{loading || !selected ? "正在加载" : selected.day.slice(5) + " · " + selected.count + " 人"}</span></div>
        <div className={styles.bars} aria-label="最近十四天学习账号注册数量" aria-busy={loading}>
          {data?.registrations.map((item, index) => <button type="button" key={item.day} aria-pressed={active === index} aria-label={item.day + " 新增 " + item.count + " 人"} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onClick={() => setActive(index)}>
            <span style={{ height: Math.max(2, item.count / maximum * 86) + "%" }} /><small>{index % 2 === 0 || index === 13 ? item.day.slice(8) : "·"}</small>
          </button>)}
        </div>
        {!loading && data && newUsers === 0 ? <p className={shared.hint}>近 14 天没有新增账号。</p> : null}
      </section>
      <section className={styles.paper}>
        <header className={shared.cardHead}><div><h2>学习资料构成</h2><p>个人保存的资料类型，与公共目录分别统计</p></div><span className={shared.pill}>{value(data?.resource_count)} 份</span></header>
        <div className={styles.distribution} aria-label="个人保存资料类型占比">{kinds.map(([kind, count], index) => <span key={kind} title={(LABELS[kind] ?? kind) + " " + count + " 份"} data-highlight={index === 0} style={{ flex: count, opacity: index === 0 ? 1 : Math.max(.3, .8 - index * .12) }} />)}</div>
        <div className={styles.kindList}>{kinds.length && !loading ? kinds.map(([kind, count], index) => <div key={kind}><span className={styles.kindDot} data-highlight={index === 0} /><span>{LABELS[kind] ?? kind}</span><strong>{count}<small>份</small></strong><span>{Math.round(count / Math.max(1, data?.resource_count ?? 0) * 100)}%</span></div>) : <div className={shared.empty}>{loading ? "正在读取资料…" : error ? "资料统计暂不可用" : "还没有保存资料"}</div>}</div>
        <p className={styles.footnote}>保存量体现资料积累，不代表学习完成或掌握程度。</p>
      </section>
    </div>
    <section className={styles.learningLine}>
      <div><Users size={16} aria-hidden /><span>学习活动</span></div>
      <p><strong>{value(data?.completed_nodes)}</strong> 个路线节点已完成</p>
      <p><strong>{value(data?.profile_count)}</strong> 组目标画像已确认</p>
      <Link className={shared.textLink} href="/admin/users?status=disabled">{value(data?.disabled_count)} 个账号已停用<ArrowUpRight size={13} aria-hidden /></Link>
    </section>
  </section>;
}
