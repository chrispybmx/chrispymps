import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './SecondaryPage.module.css';

/** Intestazione comune delle pagine secondarie: ritorno alla mappa, titolo, azione. */
export default function SecondaryPage({ title, intro, action, withNav, children }: {
  title: string; intro?: string; action?: ReactNode; withNav?: boolean; children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>← Mappa</Link>
      </header>
      <div className={`${styles.content} ${withNav ? styles.withNav : ''}`}>
        <div className={styles.heading}>
          <div>
            <h1>{title}</h1>
            {intro && <p className={styles.intro}>{intro}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </main>
  );
}
