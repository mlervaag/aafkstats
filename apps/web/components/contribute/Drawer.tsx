import type { ReactNode } from "react";
import styles from "./Contribute.module.css";

/** Én rad i registeret på Bidra: hva det gjelder, hvor mye det er, og lista bak. */
export function Drawer({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  return (
    <details className={styles.drawer}>
      <summary>{title}{count ? <span>{count}</span> : null}</summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
