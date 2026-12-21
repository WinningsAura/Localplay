"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { WATCHLIST_STORAGE_KEY } from "../lib/watchlist";
import styles from "./SiteHeader.module.css";

const items = [
  { href: "/#search", label: "Find activities", short: "Search", icon: "⌕" },
  { href: "/#explore", label: "Browse", short: "Browse", icon: "◇" },
  { href: "/watchlist", label: "Saved", short: "Saved", icon: "☆" },
  { href: "/for-organizers", label: "For organizers", short: "Organizers", icon: "+" },
];

function savedCount() {
  try {
    const value = JSON.parse(localStorage.getItem(WATCHLIST_STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.length : 0;
  } catch {
    return 0;
  }
}

export default function SiteHeader() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const update = () => setCount(savedCount());
    update();
    window.addEventListener("storage", update);
    window.addEventListener("localplay:watchlist-updated", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("localplay:watchlist-updated", update);
    };
  }, []);

  const current = (href: string) => {
    if (href === "/#search") return pathname === "/";
    if (href.startsWith("/#")) return false;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return <>
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/">
          <span aria-hidden="true">L</span><strong>Local<i>Play</i></strong>
        </Link>
        <nav className={styles.desktopNav} aria-label="Primary navigation">
          {items.map((item) => (
            <Link href={item.href} aria-current={current(item.href) ? "page" : undefined} key={item.href}>
              {item.label}
              {item.href === "/watchlist" && count > 0 && <span className={styles.count}>{count}</span>}
            </Link>
          ))}
        </nav>
      </div>
    </header>
    <nav className={styles.mobileNav} aria-label="Primary mobile navigation">
      {items.map((item) => (
        <Link href={item.href} aria-current={current(item.href) ? "page" : undefined} key={item.href}>
          <span className={styles.mobileIcon} aria-hidden="true">{item.icon}</span>
          <span>{item.short}</span>
          {item.href === "/watchlist" && count > 0 && <b>{count}</b>}
        </Link>
      ))}
    </nav>
  </>;
}
