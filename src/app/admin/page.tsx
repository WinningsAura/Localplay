import Link from "next/link";
import AdminNavigation from "../../components/AdminNavigation";
import styles from "./dashboard.module.css";

const priorities = [
  { href: "/admin/submissions", label: "Review submissions", detail: "Approve, reject, edit, and publish organizer programs.", action: "Open review queue" },
  { href: "/admin/advertising", label: "Moderate advertising", detail: "Check campaign requests before they appear publicly.", action: "Review campaigns" },
  { href: "/admin/errors", label: "Investigate errors", detail: "Resolve recent client and system issues affecting users.", action: "View system errors" },
];

const workspaces = [
  { href: "/admin/watchlists", eyebrow: "GROWTH", title: "Demand and watchlists", detail: "Understand saved programs, demand signals, and organizer interest." },
  { href: "/admin/website-leads", eyebrow: "GROWTH", title: "Provider opportunities", detail: "Prioritize organizations that can strengthen local coverage." },
  { href: "/admin/geographic-coverage", eyebrow: "DATA QUALITY", title: "Geographic coverage", detail: "Find underserved locations and inspect market coverage." },
  { href: "/admin/coverage", eyebrow: "DATA QUALITY", title: "Program quality", detail: "Target incomplete schedules, prices, ages, and registration details." },
];

export default function AdminDashboard() {
  return (
    <main className={styles.page}>
      <AdminNavigation active="/admin" />
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div><span>ADMIN WORKSPACE</span><h1>Start with what needs attention.</h1><p>Move through review work first, then use growth and quality tools to strengthen LocalPlay coverage.</p></div>
          <Link href="/admin/settings">Account settings</Link>
        </header>

        <section aria-labelledby="priority-heading">
          <div className={styles.sectionHead}><div><span>TODAY’S WORK</span><h2 id="priority-heading">Priority queues</h2></div><p>Changes remain review-based and are never published automatically.</p></div>
          <div className={styles.priorityGrid}>{priorities.map((item, index) => <article key={item.href}><span className={styles.number}>{String(index + 1).padStart(2, "0")}</span><h3>{item.label}</h3><p>{item.detail}</p><Link href={item.href}>{item.action} <span aria-hidden="true">→</span></Link></article>)}</div>
        </section>

        <section aria-labelledby="workspace-heading">
          <div className={styles.sectionHead}><div><span>EXPLORE</span><h2 id="workspace-heading">Operational workspaces</h2></div></div>
          <div className={styles.workspaceGrid}>{workspaces.map((item) => <Link href={item.href} key={item.href}><span>{item.eyebrow}</span><h3>{item.title}</h3><p>{item.detail}</p><b aria-hidden="true">↗</b></Link>)}</div>
        </section>
      </div>
    </main>
  );
}
