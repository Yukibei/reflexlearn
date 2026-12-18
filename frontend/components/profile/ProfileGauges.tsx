"use client";

import type { KeyboardEvent } from "react";
import type { KnowledgeAxis } from "@/lib/learner/types";
import styles from "@/components/learner/LearnerWorkspace.module.css";

const CENTER = 220;
const RADIUS = 134;
function point(index: number, count: number, ratio: number) {
  const angle = -Math.PI / 2 + index * Math.PI * 2 / count;
  return { x: CENTER + Math.cos(angle) * RADIUS * ratio, y: CENTER + Math.sin(angle) * RADIUS * ratio };
}

export function KnowledgeRadar({ axes, selected, onSelect }: {
  axes: KnowledgeAxis[]; selected: number; onSelect: (index: number) => void;
}) {
  const count = Math.max(3, axes.length);
  const hasShape = axes.length >= 3 && axes.every((axis) => axis.level !== null);
  const polygon = axes.map((axis, index) => {
    const p = point(index, count, (axis.level ?? 0) / 4);
    return `${p.x},${p.y}`;
  }).join(" ");
  const keyboard = (event: KeyboardEvent<SVGGElement>, index: number) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(index); }
  };
  return (
    <figure className={styles.radar} aria-label="当前目标的知识自评雷达图，等级零至四，不代表测评成绩">
      <svg viewBox="-30 28 500 384" role="group" aria-label="选择知识维度查看自评依据">
        {[1, 2, 3, 4].map((level) => <polygon key={level} points={Array.from({ length: count }, (_, index) => {
          const p = point(index, count, level / 4); return `${p.x},${p.y}`;
        }).join(" ")} fill="none" stroke={"rgb(48 48 48 / .10)"} strokeWidth="1" />)}
        {Array.from({ length: count }, (_, index) => { const p = point(index, count, 1); return <line key={index} x1={CENTER} y1={CENTER} x2={p.x} y2={p.y} stroke={"rgb(48 48 48 / .08)"} />; })}
        {hasShape ? <polygon points={polygon} fill="rgb(255 216 95 / .16)" stroke={"#303030"} strokeWidth="2" strokeLinejoin="round" /> : null}
        {axes.map((axis, index) => {
          const label = point(index, count, 1.23);
          const dot = point(index, count, (axis.level ?? 4) / 4);
          return <g key={axis.concept} className={styles.radarAxis} role="button" tabIndex={0} aria-pressed={index === selected} aria-label={`${axis.concept}：${axis.level === null ? "尚未自评" : axis.level + "级自评"}`} onClick={() => onSelect(index)} onKeyDown={(event) => keyboard(event, index)}>
            <circle cx={label.x} cy={label.y} r="24" fill="transparent" />
            <text x={label.x} y={label.y} dominantBaseline="middle" textAnchor="middle" data-active={index === selected}>
              <title>{axis.concept}</title>{axis.concept.length > 12 ? axis.concept.slice(0, 11) + "…" : axis.concept}
            </text>
            <circle cx={dot.x} cy={dot.y} r={index === selected ? 6 : 4} fill={axis.level === null ? "#e3e5e6" : index === selected ? "#ffd85f" : "#303030"} stroke={axis.level === null ? "#898989" : "#303030"} strokeWidth="1.5" strokeDasharray={axis.level === null ? "2 2" : undefined} />
          </g>;
        })}
      </svg>
    </figure>
  );
}
