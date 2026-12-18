import { BookOpen, Leaf, Sun } from "lucide-react";
import type { AvatarKind } from "@/lib/learner/types";
import styles from "./LearnerWorkspace.module.css";

export function UserAvatar({ name, kind = "initial", image, size = 72 }: { name: string; kind?: AvatarKind; image?: string; size?: number }) {
  const Icon = kind === "sun" ? Sun : kind === "leaf" ? Leaf : kind === "book" ? BookOpen : null;
  return <span className={styles.avatar} style={{ width: size, height: size, fontSize: size * .38 }} aria-hidden="true">{image ? <img src={image} alt="" width={size} height={size} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }} /> : Icon ? <Icon strokeWidth={1.5} /> : (name.trim().charAt(0) || "我").toUpperCase()}</span>;
}
