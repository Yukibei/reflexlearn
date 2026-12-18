"use client";

import { useRef } from "react";
import { FileUp } from "lucide-react";
import { isInternal, RESOURCE_KINDS, type CatalogInput, type CatalogOptions } from "@/lib/management/resources";
import styles from "./Resources.module.css";

interface Props {
  value: CatalogInput; options: CatalogOptions | null; disabled: boolean;
  onChange: (value: CatalogInput) => void; onError: (message: string) => void;
}

export function ResourceEditor({ value, options, disabled, onChange, onError }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const internal = isInternal(value.type);
  const patch = (next: Partial<CatalogInput>) => onChange({ ...value, ...next });
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.(md|txt)$/i.test(file.name) || file.size > 240000) { onError("请选择不超过 240 KB 的 Markdown 或文本文件。"); return; }
    try {
      const content = await file.text();
      if (content.length > 60000) { onError("正文最多 60000 字，请精简后导入。"); return; }
      patch({ content });
    } catch { onError("文件未能读取，请重新选择。"); }
    finally { if (fileInput.current) fileInput.current.value = ""; }
  };
  return <fieldset className={styles.fields} disabled={disabled}>
    <div className={styles.fieldGroup}><h3><span>01</span>内容主体</h3>
    <label>标题<input required maxLength={200} value={value.title} onChange={(e) => patch({ title: e.target.value })} placeholder="写明这份资料的主题" /></label>
    <label>资源形式<select value={value.type} onChange={(e) => {
        const type = e.target.value as CatalogInput["type"];
        if (isInternal(type) !== internal && (value.content || value.href) && !window.confirm("切换站内 / 外部形式将清空正文和来源链接，是否继续？")) return;
        patch({ type, ...(isInternal(type) !== internal ? { content: "", href: "" } : {}) });
      }}>{Object.entries(RESOURCE_KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label>简介<textarea required className={styles.shortText} rows={3} maxLength={1000} value={value.summary} onChange={(e) => patch({ summary: e.target.value })} placeholder="适合谁、解决什么问题、建议怎样使用" /></label>
    {internal ? <label><span className={styles.fieldTitle}>正文 <span>Markdown · {value.content.length} / 60000</span><button type="button" disabled={disabled} onClick={() => fileInput.current?.click()}><FileUp size={13} aria-hidden />导入文本</button></span><input ref={fileInput} type="file" hidden accept=".md,.txt,text/plain,text/markdown" onChange={(e) => void importFile(e.target.files?.[0])} /><textarea className={styles.bodyText} required rows={16} maxLength={60000} value={value.content} onChange={(e) => patch({ content: e.target.value })} placeholder="## 学习目标&#10;&#10;在这里编写知识卡、练习题或代码说明…" /></label> : <label>原始链接<input required type="url" maxLength={2000} value={value.href} onChange={(e) => patch({ href: e.target.value })} placeholder="https://… 具体文章、课程或视频" /><small>保留出处与自己的摘要，原文在原平台阅读。</small></label>}
    </div><div className={styles.fieldGroup}><h3><span>02</span>分类与关联</h3>
    <div className={styles.fieldPair}>
      <label>内容分类<select value={value.topic_id} onChange={(e) => patch({ topic_id: e.target.value, unit_ids: [] })}>{options?.topics.map((topic) => <option key={topic.topic_id} value={topic.topic_id}>{topic.title}</option>)}</select></label>
      <label>适用阶段<select value={value.level} onChange={(e) => patch({ level: e.target.value })}>{["入门", "基础", "进阶", "深入"].map((level) => <option key={level}>{level}</option>)}</select></label>
    </div>
    <label>标签<input value={value.tags.join("，")} maxLength={328} onChange={(e) => patch({ tags: e.target.value.split(/[,，]/).map((tag) => tag.trim()).slice(0, 8) })} placeholder="用逗号分隔，最多 8 项" /></label>
    <div className={styles.unitField}><span>归入学习单元 <small>可选</small></span><div>{options?.units.filter((unit) => unit.topic_id === value.topic_id).map((unit) => <label key={unit.unit_id}><input type="checkbox" checked={value.unit_ids.includes(unit.unit_id)} onChange={(e) => patch({ unit_ids: e.target.checked ? [...value.unit_ids, unit.unit_id] : value.unit_ids.filter((id) => id !== unit.unit_id) })} /><span>{unit.title}</span></label>)}</div></div>
    </div><div className={styles.fieldGroup}><h3><span>03</span>来源与版本</h3>
    <label>作者 / 来源<input required maxLength={120} value={value.author} onChange={(e) => patch({ author: e.target.value })} placeholder="本站编辑或原作者" /></label>
    {!internal ? <label>访问条件<input value={value.access_note ?? ""} maxLength={240} onChange={(e) => patch({ access_note: e.target.value })} placeholder="如需报名、登录或付费，按实际页面填写；未知时留空" /></label> : null}
    {!internal ? <div className={styles.fieldPair}><label>所属课程<input value={value.course_title ?? ""} maxLength={200} onChange={(e) => patch({ course_title: e.target.value })} placeholder="有真实课程关系时填写" /></label><label>具体章节<input value={value.chapter_title ?? ""} maxLength={200} onChange={(e) => patch({ chapter_title: e.target.value })} placeholder="目录入口可留空，具体章节按原站填写" /></label></div> : null}
    <label>版本 / 使用说明<input value={value.version_note} maxLength={300} onChange={(e) => patch({ version_note: e.target.value })} placeholder="例如：适用的工具版本、先修要求（可选）" /></label>
    <label>原始发表日期<input type="date" value={value.source_published_at ?? ""} onChange={(e) => patch({ source_published_at: e.target.value || null })} /><small>不知道可以留空，站内上架时间由系统另行记录。</small></label>
    <div className={styles.fieldPair}>
      <label>语言<input value={value.language} maxLength={30} onChange={(e) => patch({ language: e.target.value })} placeholder="中文 / 英文" /></label>
      <label>预计用时（分钟）<input type="number" min={1} max={10080} value={value.estimated_minutes ?? ""} onChange={(e) => patch({ estimated_minutes: e.target.value ? Number(e.target.value) : null })} placeholder="可不填" /></label>
    </div>
    </div>
  </fieldset>;
}
