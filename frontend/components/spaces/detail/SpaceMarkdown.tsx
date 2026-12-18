"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import styles from "./content.module.css";

export default function SpaceMarkdown({ content }: { content: string }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        skipHtml
        components={{
          a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
          table: ({ children }) => <div className="ws-scroll max-w-full"><table>{children}</table></div>,
          pre: ({ children }) => <pre className="ws-scroll">{children}</pre>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
