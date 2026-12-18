"use client";

import { useId, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Tabs } from "radix-ui";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpenText, Clock3, Lightbulb, ListChecks, MessageCircle, PencilLine, Target } from "lucide-react";
import type { SpacePathStep } from "@/lib/types";
import { PlanActionPanel } from "./PlanActionPanel";
import { PlanMaterials } from "./PlanMaterials";
import { stepRequirements } from "@/components/spaces/spaceView";
import { nodeEstimate, stepStatus, stepTitle } from "./planView";
import styles from "./PlanWorkspace.module.css";

const SpaceMarkdown = dynamic(() => import("@/components/spaces/detail/SpaceMarkdown"), {
  loading: () => <p className={styles.muted}>正在排版学习说明…</p>,
});

interface Props {
  step: SpacePathStep;
  steps: SpacePathStep[];
  index: number;
  direction: number;
  goalId: string;
  token: string;
  onSelect: (index: number) => void;
  onChanged: () => void;
}

export function PlanNodeDetail({ step, steps, index, direction, goalId, token, onSelect, onChanged }: Props) {
  const [tab, setTab] = useState("guide");
  const reduceMotion = useReducedMotion();
  const tabsId = useId();
  const title = stepTitle(step);
  const earlierUnfinished = steps.slice(0, index).filter((item) => item.mastery_status !== "done").length;
  const topic = encodeURIComponent(step.concept || title);
  return (
    <motion.article
      id="plan-node-detail" className={styles.detail} aria-label={`节点 ${index + 1}：${title}`}
      custom={direction}
      variants={{
        enter: (movement: number) => ({ opacity: 0, x: reduceMotion ? 0 : movement * 6 }),
        visible: { opacity: 1, x: 0 },
        leave: (movement: number) => ({ opacity: 0, x: reduceMotion ? 0 : movement * -4 }),
      }}
      initial="enter" animate="visible" exit="leave"
      transition={{ duration: reduceMotion ? 0 : 0.2 }}
    >
      <header className={styles.detailHeader}>
        <div className={styles.chapterHeading}>
          <h2>{title}</h2>
          <span className={styles.status} data-status={step.mastery_status}>{stepStatus(step)}</span>
        </div>
        <div className={styles.detailMeta}>
          <span><Clock3 size={16} aria-hidden /> {nodeEstimate(step)}</span>
          <Link href={`/chat?action=explain&topic=${topic}`}>请导师讲解 <ArrowUpRight size={15} aria-hidden /></Link>
          <Link href={`/chat?action=practice&topic=${topic}`}><MessageCircle size={16} aria-hidden />请导师出题</Link>
          {step.item_id ? <Link href={`/mistakes?create=1&node=${step.item_id}&topic=${topic}`}>记录本节错题 <PencilLine size={14} aria-hidden /></Link> : null}
        </div>
      </header>

      <Tabs.Root value={tab} onValueChange={setTab}>
        <LayoutGroup id={tabsId}>
          <Tabs.List aria-label="节点内容" className={styles.tabList}>
            {[{ value: "guide", label: "学习指引", icon: ListChecks }, { value: "materials", label: "学习资料", icon: BookOpenText }, { value: "feedback", label: "完成反馈", icon: PencilLine }].map(({ value, label, icon: Icon }) => (
              <Tabs.Trigger key={value} value={value}>
                <Icon size={16} aria-hidden />{label}
                {value === "materials" ? <span className={styles.tabCount}>{step.resources.length}</span> : null}
                {tab === value ? <motion.span className={styles.tabSelection} layoutId="tab-selection" transition={{ duration: reduceMotion ? 0 : 0.2 }} /> : null}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </LayoutGroup>
        <div className={styles.detailBody}>
          {earlierUnfinished > 0 && step.mastery_status !== "done" ? <p className={styles.previewNotice}>前面还有 {earlierUnfinished} 个阶段未完成</p> : null}

          <Tabs.Content value="guide" className={styles.tabContent}>
            <section>
              <div className={styles.sectionHeading}><span className={styles.sectionIcon}><Target size={17} aria-hidden /></span><h3>学习目标</h3></div>
              {step.objective ? (
                <dl className={styles.requirements}>
                  {stepRequirements(step.objective).map(({ label, content }, i) => (
                    <div key={i}><dt>{label}</dt><dd><SpaceMarkdown content={content} /></dd></div>
                  ))}
                </dl>
              ) : <p className={styles.muted}>暂无完成要求</p>}
            </section>
            {step.knowledge_points.length > 0 && (
              <section className={styles.knowledgeSection}>
                <div className={styles.sectionHeading}><span className={styles.sectionIcon}><ListChecks size={16} aria-hidden /></span><h3>知识点</h3></div>
                <ul className={styles.knowledgeList}>{step.knowledge_points.map((point, i) => <li key={point}><span>{String(i + 1).padStart(2, "0")}</span><p>{point}</p></li>)}</ul>
              </section>
            )}
            {step.rationale && (
              <details className={styles.rationalePanel}>
                <summary><Lightbulb size={17} aria-hidden />安排依据</summary>
                <SpaceMarkdown content={step.rationale} />
              </details>
            )}
          </Tabs.Content>

          <Tabs.Content forceMount value="materials" className={styles.tabContent}>
            <PlanMaterials resources={step.resources} goalId={goalId} itemId={step.item_id} concept={step.concept || title} active={tab === "materials"} onChanged={onChanged} onFeedback={() => {
                setTab("feedback");
                document.getElementById("plan-reading")?.scrollIntoView({ block: "start" });
              }} />
          </Tabs.Content>
          <Tabs.Content forceMount value="feedback" className={styles.tabContent}>
            <PlanActionPanel step={step} goalId={goalId} token={token} onChanged={onChanged} />
          </Tabs.Content>
        </div>
      </Tabs.Root>

      <nav className={styles.stepNavigation} aria-label="前后节点">
        <button type="button" disabled={index === 0} onClick={() => onSelect(index - 1)}><ArrowLeft size={16} aria-hidden />上一阶段</button>
        <span className={styles.browseHint}>{index + 1} / {steps.length}</span>
        <button type="button" disabled={index === steps.length - 1} onClick={() => onSelect(index + 1)}>下一阶段<ArrowRight size={16} aria-hidden /></button>
      </nav>
    </motion.article>
  );
}
