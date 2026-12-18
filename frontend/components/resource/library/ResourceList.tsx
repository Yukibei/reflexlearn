import type { LibraryEntry } from "@/lib/resourceLibraryApi";
import { ResourceCatalogCard } from "./ResourceCatalogCard";
import styles from "./ResourceLibrary.module.css";

export function ResourceList({ resources }: { resources: LibraryEntry[] }) {
  return (
    <div className={styles.grid}>
      {resources.map((item) => <ResourceCatalogCard key={item.resource_id} item={item} personal />)}
    </div>
  );
}
