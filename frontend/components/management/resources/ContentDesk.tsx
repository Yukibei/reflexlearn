import Link from "next/link";
import { ArrowUpRight, Bell, CheckCheck, FilePlus2 } from "lucide-react";
import type { ManagementOverview } from "@/lib/management/types";
import styles from "../Overview.module.css";

export function ContentDesk({ data, loading }: { data: ManagementOverview | null; loading: boolean }) {
  const counts = data?.catalog_counts;
  return <section className={styles.contentDesk} aria-busy={loading}>
    <div className={styles.publishedPanel}>
      <span>公共内容库</span>
      <div className={styles.publishedCount}><strong>{loading || !counts ? "—" : counts.published}</strong><span>份已发布资源</span></div>
      <p>站内知识卡、练习与外部来源，在这里统一维护。</p>
      <div className={styles.contentStates}><span>草稿 <b>{loading || !counts ? "—" : counts.draft}</b></span><span>已下架 <b>{loading || !counts ? "—" : counts.withdrawn}</b></span><Link href="/admin/resources">管理内容<ArrowUpRight size={13} aria-hidden /></Link></div>
    </div>
    <div className={styles.queuePanel}>
      <header><div><h2>待发布内容</h2><p>继续整理尚未公开的草稿</p></div><Link href="/admin/resources?new=1"><FilePlus2 size={14} aria-hidden />录入资源</Link></header>
      <div className={styles.queue}>{!loading && data?.pending_resources.length ? data.pending_resources.map((item) => <Link key={item.resource.resource_id} href={"/admin/resources?resource=" + encodeURIComponent(item.resource.resource_id)}>
        <div><span>草稿</span><strong>{item.resource.title}</strong></div><ArrowUpRight size={14} aria-hidden />
      </Link>) : <div className={styles.queueEmpty}><CheckCheck size={24} strokeWidth={1.3} aria-hidden /><div><strong>{loading ? "正在读取内容…" : data ? "当前草稿已处理完毕" : "内容暂时无法读取"}</strong><p>{data && !loading ? "可以录入新资料，或检查已发布的内容。" : "连接恢复后可继续处理内容。"}</p></div></div>}</div>
      <footer className={styles.announcementLink}><div><Bell size={14} aria-hidden /><span>{loading || !data ? "—" : data.published_announcements} 条公告正在展示</span></div><Link href="/admin/announcements">管理公告<ArrowUpRight size={13} aria-hidden /></Link></footer>
    </div>
  </section>;
}
