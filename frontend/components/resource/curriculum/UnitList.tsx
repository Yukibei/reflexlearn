import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { LearningUnit, LibraryTopic } from "@/lib/resourceLibraryApi";
import styles from "./curriculum.module.css";

interface UnitListProps {
  units: LearningUnit[];
  allUnits: LearningUnit[];
  topics: LibraryTopic[];
  collapsible?: boolean;
}

export function UnitList({ units, allUnits, topics, collapsible = false }: UnitListProps) {
  if (!units.length) return <p className={styles.muted}>这个专题的学习单元仍在整理，可以先浏览已收录资料。</p>;
  const list = (
    <ol className={styles.unitList}>
      {units.map((unit, index) => (
        <li key={unit.unit_id} className={styles.unit}>
          <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
          <div>
            <p className={styles.eyebrow}>{topics.find((topic) => topic.topic_id === unit.topic_id)?.title} · {unit.level} · {unit.resource_ids.length} 份资料</p>
            <h3><Link href={`/resources/units/${unit.unit_id}`}>{unit.title} <ArrowUpRight size={15} aria-hidden /></Link></h3>
            <p>{unit.summary}</p>
            <div className={styles.prerequisites}><span>先修：</span>{unit.prerequisites.length ? unit.prerequisites.map((id) => <Link key={id} href={`/resources/units/${id}`}>{allUnits.find((entry) => entry.unit_id === id)?.title ?? id}</Link>) : <span>可从本单元开始</span>}</div>
          </div>
        </li>
      ))}
    </ol>
  );
  return collapsible ? (
    <details className={styles.unitDisclosure}>
      <summary><span>按学习单元推进</span><span>{units.length} 个单元 · 展开学习顺序</span></summary>
      <p className={styles.intro}>每个单元都有知识卡、外部参考与练习；按已有基础选择起点，不会自动创建学习目标。</p>
      {list}
    </details>
  ) : list;
}
