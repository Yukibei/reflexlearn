import { LANGUAGE_PREFERENCES, RESOURCE_SOURCES } from "@/lib/resources/discoveryFilters";
import type { LearningPreferences } from "@/lib/learner/types";
import styles from "@/components/learner/LearnerWorkspace.module.css";

export function ResourcePreferences({ value, onChange }: {
  value: LearningPreferences; onChange: (next: LearningPreferences) => void;
}) {
  return <>
    <div><p className={styles.hint}>学习资料语言{value.language === null ? " · 当前为默认规则" : ""}</p><div className={styles.scale}>{LANGUAGE_PREFERENCES.map((item) =>
      <button key={item.value} type="button" aria-pressed={(value.language ?? "zh") === item.value} onClick={() => onChange({ ...value, language: item.value })}>{item.label}</button>,
    )}</div></div>
    <div><p className={styles.hint}>偏好的视频与课程平台 · 可多选</p><div className={styles.scale}>{RESOURCE_SOURCES.filter((item) => ["bilibili", "icourse163", "imooc", "youtube"].includes(item.value)).map((item) =>
      <button key={item.value} type="button" aria-pressed={value.preferred_sources.includes(item.value)} onClick={() => onChange({
        ...value, preferred_sources: value.preferred_sources.includes(item.value)
          ? value.preferred_sources.filter((source) => source !== item.value) : [...value.preferred_sources, item.value],
      })}>{item.label}</button>,
    )}</div></div>
  </>;
}
