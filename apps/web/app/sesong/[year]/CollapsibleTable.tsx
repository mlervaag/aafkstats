"use client";

import { useState, type ReactNode } from "react";
import styles from "./Season.module.css";

/**
 * Tabellen samlet rundt AaFK på telefon.
 *
 * Seksten rader med åtte kolonner fyller tre skjermer på en telefon, og de
 * fleste vil se AaFK og naboene. Radene lenger unna skjules med CSS bare på
 * smale skjermer, og knappen viser dem. På stor skjerm vises alt og knappen
 * er borte.
 */
export function CollapsibleTable({ children, total, hidden }: { children: ReactNode; total: number; hidden: number }) {
  const [open, setOpen] = useState(false);
  if (hidden === 0) return <>{children}</>;
  return (
    <div className={open ? styles.tableWrap : `${styles.tableWrap} ${styles.collapsed}`}>
      {children}
      <button type="button" className={`${styles.chip} ${styles.toggle}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Vis færre lag" : `Hele tabellen · ${total} lag`}
      </button>
    </div>
  );
}
