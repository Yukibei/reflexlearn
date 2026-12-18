"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Check, Crosshair, Route } from "lucide-react";
import type { SpacePathStep } from "@/lib/types";
import { doneStepCount } from "@/components/spaces/spaceView";
import { stepKey, stepStatus, stepTitle } from "./planView";
import styles from "./PlanWorkspace.module.css";

interface Props {
  steps: SpacePathStep[];
  selectedIndex: number;
  currentIndex: number;
  onSelect: (index: number) => void;
}

export function PlanTimeline({ steps, selectedIndex, currentIndex, onSelect }: Props) {
  const selectedButton = useRef<HTMLButtonElement>(null);
  const [requestedFilter, setFilter] = useState<"all" | "unfinished">("all");
  const reduceMotion = useReducedMotion();
  const layoutId = useId();
  const done = doneStepCount(steps);
  const percent = steps.length ? Math.round(done / steps.length * 100) : 0;
  const selectedDone = steps[selectedIndex]?.mastery_status === "done";
  const filter = selectedDone ? "all" : requestedFilter;
  const changeFilter = (value: "all" | "unfinished") => {
    if (value === "unfinished" && selectedDone && currentIndex >= 0) onSelect(currentIndex);
    setFilter(value);
  };
  const visible = steps.map((step, index) => ({ step, index }))
    .filter(({ step }) => filter === "all" || step.mastery_status !== "done");
  const revealSelected = useCallback(() => {
    const button = selectedButton.current;
    const list = button?.closest("ol");
    if (!button || !list) return;
    const left = button.getBoundingClientRect().left - list.getBoundingClientRect().left;
    if (left < 0 || left + button.offsetWidth > list.clientWidth) {
      list.scrollBy({ left: left - (list.clientWidth - button.offsetWidth) / 2, behavior: reduceMotion ? "auto" : "smooth" });
    }
  }, [reduceMotion]);

  useEffect(() => {
    if (selectedDone) setFilter("all");
    const frame = requestAnimationFrame(revealSelected);
    return () => cancelAnimationFrame(frame);
  }, [selectedIndex, selectedDone, filter, revealSelected]);

  return (
    <LayoutGroup id={layoutId}>
      <aside className={styles.rail} aria-label="路线目录">
        <div className={styles.railHeading}>
          <div className={styles.railTitle}><h2><Route size={18} aria-hidden />阶段目录</h2><span>已完成 {done} / {steps.length}</span></div>
          <div className={styles.progress} role="progressbar" aria-label="节点完成率" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <motion.span initial={false} animate={{ scaleX: percent / 100 }} transition={{ duration: reduceMotion ? 0 : 0.2 }} />
          </div>
          <div className={styles.railTools}>
            <div className={styles.filters} aria-label="筛选路线节点">
              {(["all", "unfinished"] as const).map((value) => (
                <button key={value} type="button" aria-pressed={filter === value} disabled={value === "unfinished" && currentIndex < 0} onClick={() => changeFilter(value)}>
                  {filter === value ? <motion.span className={styles.filterThumb} layoutId="filter" transition={{ duration: reduceMotion ? 0 : 0.2 }} /> : null}
                  <span>{value === "all" ? "全部" : "未完成"}</span>
                </button>
              ))}
            </div>
            {currentIndex >= 0 ? <button type="button" className={styles.locate} onClick={() => { setFilter("all"); onSelect(currentIndex); requestAnimationFrame(revealSelected); }}><Crosshair size={15} aria-hidden /> 当前阶段</button> : null}
          </div>
        </div>
        <motion.ol layoutScroll className={`ws-scroll ${styles.nodeList}`}>
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map(({ step, index }) => {
              const selected = index === selectedIndex;
              const done = step.mastery_status === "done";
              return (
                <motion.li
                  key={stepKey(step)} className={styles.nodeItem}
                  layout={reduceMotion ? false : "position"}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
                  animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.2 }}
                >
                  <button
                    ref={selected ? selectedButton : undefined} type="button"
                    title={stepTitle(step)} className={styles.nodeButton} data-selected={selected}
                    aria-current={selected ? "step" : undefined} aria-controls="plan-node-detail"
                    onClick={() => onSelect(index)}
                  >
                    {selected ? <motion.span layoutId="selected-node" className={styles.nodeSelection} transition={{ duration: reduceMotion ? 0 : 0.2 }} /> : null}
                    <span className={styles.nodeLabel}>
                      <span className={styles.nodeMeta}>
                        {done && <Check size={15} aria-hidden />}
                        {String(index + 1).padStart(2, "0")} · {stepStatus(step)}
                        {index === currentIndex && <span className={styles.currentLabel}>当前</span>}
                      </span>
                      <span className={styles.nodeTitle}>{stepTitle(step)}</span>
                    </span>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ol>
      </aside>
    </LayoutGroup>
  );
}
