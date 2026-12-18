import SpaceMarkdown from "@/components/spaces/detail/SpaceMarkdown";
import styles from "./curriculum.module.css";

export function LessonContent({ content }: { content: string }) {
  const marker = "\n## 参考思路\n";
  const boundary = content.indexOf(marker);
  if (boundary < 0) return <SpaceMarkdown content={content} />;
  return (
    <div className={styles.lesson}>
      <SpaceMarkdown content={content.slice(0, boundary)} />
      <details className={styles.answer}>
        <summary>完成尝试后，展开参考思路</summary>
        <SpaceMarkdown content={content.slice(boundary + marker.length)} />
      </details>
    </div>
  );
}
