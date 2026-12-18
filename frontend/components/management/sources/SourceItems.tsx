import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { ITEM_STATES, type SourceItem, type SourcePage } from "@/lib/management/sources";
import shared from "../Management.module.css";
import styles from "./Sources.module.css";

interface Props { data: SourcePage | null; loading: boolean; busy: boolean; running: boolean; publish: boolean; onApply: (item: SourceItem) => void; onPage: (page: number) => void }
export function SourceItems({ data, loading, busy, running, publish, onApply, onPage }: Props) {
  return <div aria-busy={loading}>
    {!data ? <div className={shared.empty}>{loading ? "正在加载目录…" : "目录暂时无法读取"}</div> : data.items.length === 0 ? <div className={shared.empty}><strong>暂无符合条件的条目</strong><p>可以切换筛选，或先同步该网站的公开教程目录。</p></div> : <div className={styles.items}>{data.items.map((item) => <article key={item.href} className={styles.item}>
      <div className={styles.itemBody}><div className={styles.itemHead}><span className={styles.state} data-state={item.state}>{ITEM_STATES[item.state]}</span><small>{item.catalog_state === "published" ? "公共资料已发布" : item.catalog_state === "draft" ? "公共资料为草稿" : item.catalog_state === "withdrawn" ? "公共资料已下架" : "未生成公共资料"}</small></div>
        <h3>{item.title || item.href}</h3><p className={styles.path}>{item.path.join(" / ") || "目录层级尚未取得"}</p>
        {item.note ? <p className={styles.note}>{item.note}</p> : null}
        {item.state === "changed" && item.snapshot ? <details className={styles.review}><summary>查看待采用的来源信息</summary><p>{item.snapshot.value.summary}</p><small>分类：{item.snapshot.value.topic_id} · 难度：{item.snapshot.value.level} · 标签：{item.snapshot.value.tags.join("、")}</small><p>采用后会替换公共资料元信息。{publish ? "核对后重新发布并尝试同步索引。" : "保存为草稿，随后在公共资源中预览发布。"}个人笔记与已保存的副本保留。</p></details> : null}
        <div className={styles.itemLinks}><a href={item.snapshot?.value.href || item.href} target="_blank" rel="noreferrer">原站页面 <ArrowUpRight size={13} /></a>{item.resource_id ? <Link href={`/admin/resources?resource=${encodeURIComponent(item.resource_id)}`}>查看 / 维护公共资料</Link> : null}<small>{item.checked_at ? `核对于 ${new Date(item.checked_at).toLocaleString("zh-CN")}` : "尚未核对"}</small></div>
      </div>
      {item.state === "changed" && item.snapshot && item.catalog_version > 0 ? <button className={shared.quiet} type="button" disabled={busy || running} onClick={() => onApply(item)}><Check size={14} />采用来源信息</button> : null}
    </article>)}</div>}
    {data && data.total > 0 ? <div className={shared.pagination}><span>共 {data.total} 项 · 第 {data.page} / {Math.max(1, Math.ceil(data.total / data.page_size))} 页</span><div><button type="button" className={shared.quiet} disabled={loading || busy || data.page <= 1} onClick={() => onPage(data.page - 1)}>上一页</button><button type="button" className={shared.quiet} disabled={loading || busy || data.page * data.page_size >= data.total} onClick={() => onPage(data.page + 1)}>下一页</button></div></div> : null}
  </div>;
}
