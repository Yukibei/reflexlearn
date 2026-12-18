"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpenText, Code2, GraduationCap, Play, RefreshCw } from "lucide-react";
import { recommendationStatus, saveCandidate, type ResourceCandidate } from "@/lib/resourceDiscoveryApi";
import { addNodeMaterial } from "@/lib/goals/nodeApi";
import { RESOURCE_SOURCES, type SourceFilter } from "@/lib/resources/discoveryFilters";
import { getErrorMessage } from "@/lib/apiClient";
import { NodeCandidates } from "./NodeCandidates";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import { useNodeDiscovery } from "./useNodeDiscovery";
import styles from "./NodeDiscovery.module.css";

interface Props {
  itemId: number; goal: string; concept: string; token: string;
  autoDiscover?: boolean; onChanged: () => void;
}

const GROUPS = [
  { id: "video", label: "视频讲解", icon: Play },
  { id: "course", label: "系统课程", icon: GraduationCap },
  { id: "reading", label: "阅读与文档", icon: BookOpenText },
  { id: "practice", label: "练习与代码", icon: Code2 },
] as const;
type Group = typeof GROUPS[number]["id"];
function groupFor(type: string): Group {
  return type === "external_video" || type === "video" ? "video" : type === "oer" ? "course" : type === "quiz" || type === "code" ? "practice" : "reading";
}


export function NodeDiscovery({ itemId, goal, concept, token, autoDiscover = false, onChanged }: Props) {
  const [filter, setFilter] = useState<Group | "all">("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const discovery = useNodeDiscovery(itemId, goal, token, autoDiscover, filter, source);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const items = discovery.items;
  const visible = filter === "all" ? items : items.filter((item) => groupFor(item.type) === filter);
  const status = discovery.result ? recommendationStatus(discovery.result) : "";
  const save = async (item: ResourceCandidate) => {
    setBusy(item.resource_id); setMessage("");
    let persisted = false;
    try {
      const resource = await saveCandidate(token, item, concept);
      persisted = true;
      await addNodeMaterial(token, itemId, { resource_id: resource.resource_id });
      setSaved((ids) => [...ids, item.resource_id]);
      setMessage("已加入本节学习资料，可以从上方打开学习。");
      onChanged();
    } catch (cause: unknown) {
      setMessage(persisted ? "资料已保存到资源库，但关联本节失败，请重试关联。" : getErrorMessage(cause));
    } finally { setBusy(""); }
  };
  return <section className={styles.section} aria-label="本节推荐资料">
    <header className={styles.header}><div><h3>为这一站选资料</h3><p>先看视频建立直观理解，再结合文档和练习。整套课程会优先查找相关章节，保存后加入本节。</p></div><button type="button" className={styles.refresh} disabled={discovery.loading || Boolean(busy)} onClick={discovery.refresh}><RefreshCw size={13} aria-hidden />{discovery.loading ? "正在查找…" : discovery.requested ? "更新推荐" : "发现本节点的学习资料"}</button></header>
    <div className={styles.filters} aria-label="推荐资料形式"><button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>全部 <span>{discovery.loading ? "—" : items.length}</span></button>{GROUPS.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}><Icon size={14} aria-hidden />{label}<span>{discovery.loading ? "—" : items.filter((item) => groupFor(item.type) === id).length}</span></button>)}</div>
    <div className={styles.sourceFilter}><span>来源平台</span><ResourceSelect compact label="本节资料来源平台" value={source} options={[{ value: "all", label: "不限平台" }, ...RESOURCE_SOURCES]} onChange={(value) => setSource(value as SourceFilter)} /></div>
    {discovery.result?.context_note ? <p className={styles.context}>{discovery.result.context_note}</p> : null}
    {discovery.result?.query.search_terms.length ? <p className={styles.context}>本节检索 · {discovery.result.query.search_terms.join(" / ")}</p> : null}
    {discovery.loading ? <p role="status" className={styles.status}>正在结合本节知识点查找视频、课程章节与阅读资料…</p> : null}
    {discovery.error ? <p role="alert" className={styles.status}>{discovery.error}<button type="button" onClick={discovery.refresh}>重新查找</button></p> : null}
    {status ? <p role="status" className={styles.status}>{status}</p> : null}
    {message ? <p role="status" className={styles.status}>{message}</p> : null}
    {visible.length ? <NodeCandidates items={visible} busy={busy} saved={saved} message={message} onSave={(item) => void save(item)} /> : !discovery.loading && discovery.result ? <div className={styles.empty}><h4>{filter === "video" ? "本次尚未找到合适的视频" : filter === "practice" ? "本次尚未找到相关练习" : "本次没有匹配的资料"}</h4><p>{filter === "video" ? "可以先学习本节已有的文档，或到资源库继续挑选课程。没有匹配到章节的课程不会被标为本节视频。" : "可以切换其他形式，或到资源库补充资料。"}</p><Link href={`/resources?q=${encodeURIComponent(concept || goal)}`}>到资源库继续查找</Link></div> : null}
  </section>;
}
