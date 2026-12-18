"use client";

import { useEffect, useId, useState } from "react";
import styles from "./GrowthDashboard.module.css";

interface TrendPoint { id: string; recorded_at: string; value: number; label: string }
const H = 240, LEFT = 34, RIGHT = 18, TOP = 18, BOTTOM = 30;
const date = (value: string) => new Date(value).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });

export function GrowthTrendChart({ points, unit, ceiling, emptyText }: {
  points: TrendPoint[]; unit: string; ceiling?: number; emptyText: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width:700px)");
    const update = () => setNarrow(query.matches);
    update(); query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const W = narrow ? 360 : 760;
  const gradient = useId().replaceAll(":", "");
  if (points.length < 2) return <div className={styles.empty}><p>{emptyText}</p><span>每次确认都会保留自己的判断依据。</span></div>;
  const selected = Math.min(active ?? points.length - 1, points.length - 1);
  const current = points[selected];
  const maximum = ceiling ?? Math.max(2, ...points.map((point) => point.value));
  const start = new Date(points[0].recorded_at).getTime(), end = new Date(points.at(-1)!.recorded_at).getTime();
  const x = (point: TrendPoint) => LEFT + (end > start ? (new Date(point.recorded_at).getTime() - start) / (end - start) : .5) * (W - LEFT - RIGHT);
  const y = (point: TrendPoint) => TOP + (1 - point.value / maximum) * (H - TOP - BOTTOM);
  const line = points.map((point) => `${x(point)},${y(point)}`).join(" ");
  const labels = [...new Set([0, Math.floor((points.length - 1) / 3), Math.floor((points.length - 1) * 2 / 3), points.length - 1])];
  const ticks = [...new Set([0, Math.round(maximum / 2), maximum])];
  return <>
    <div className={styles.trendTop}><div className={styles.metric}><strong className={styles.number}>{ceiling ? current.value.toFixed(1) : current.value}</strong><span className={styles.unit}>{unit}</span></div><span className={styles.tooltip} aria-live="polite">{date(current.recorded_at)} · {current.label}</span></div>
    <figure className={styles.chart} aria-label={`${unit}随时间的变化`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="group" aria-label="点击或聚焦数据点查看记录">
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#303030" stopOpacity=".1" /><stop offset="1" stopColor="#303030" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((level) => { const yy = TOP + (1 - level / maximum) * (H - TOP - BOTTOM); return <g key={level}><text x="0" y={yy + 3}>{level}</text><line x1={LEFT} x2={W - RIGHT} y1={yy} y2={yy} stroke="rgb(48 48 48 / .07)" strokeDasharray="2 5" /></g>; })}
        <polygon points={`${x(points[0])},${H - BOTTOM} ${line} ${x(points.at(-1)!)},${H - BOTTOM}`} fill={`url(#${gradient})`} />
        <polyline points={line} fill="none" stroke="#303030" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <line x1={x(current)} x2={x(current)} y1={TOP} y2={H - BOTTOM} stroke="#898989" strokeDasharray="3 5" opacity=".5" />
        {points.map((point, index) => <g key={point.id} role="button" tabIndex={0} aria-label={`${date(point.recorded_at)}，${point.value}${unit}`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onClick={() => setActive(index)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setActive(index); } }}>
          <circle cx={x(point)} cy={y(point)} r="10" fill="transparent" />
          <circle cx={x(point)} cy={y(point)} r={selected === index ? 5.5 : 2.5} fill={selected === index ? "#ffd85f" : "#f4f4f1"} stroke="#303030" strokeWidth="1.5" />
        </g>)}
        {labels.map((index) => <text key={index} x={x(points[index])} y={H - 2} textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}>{date(points[index].recorded_at)}</text>)}
      </svg>
    </figure>
  </>;
}
