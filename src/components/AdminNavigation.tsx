"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./AdminNavigation.module.css";

type Destination = {
  href: string;
  icon: string;
  label: string;
  description: string;
};

type DestinationGroup = {
  label: string;
  destinations: readonly Destination[];
};

const destinationGroups: readonly DestinationGroup[] = [
  {
    label: "Review",
    destinations: [
      {
        href: "/admin/submissions",
        icon: "✓",
        label: "Submissions",
        description: "Review organizer submissions",
      },
      {
        href: "/admin/advertising",
        icon: "★",
        label: "Advertising",
        description: "Moderate campaign requests",
      },
      {
        href: "/admin/messages",
        icon: "✉",
        label: "Messages",
        description: "Answer contact requests",
      },
    ],
  },
  {
    label: "Growth",
    destinations: [
      {
        href: "/admin/watchlists",
        icon: "↗",
        label: "Analytics",
        description: "Follow demand and watchlists",
      },
      {
        href: "/admin/website-leads",
        icon: "$",
        label: "Website leads",
        description: "Find provider opportunities",
      },
    ],
  },
  {
    label: "Data quality",
    destinations: [
      {
        href: "/admin/geographic-coverage",
        icon: "⌖",
        label: "Geography",
        description: "Inspect coverage by location",
      },
      {
        href: "/admin/coverage",
        icon: "✦",
        label: "Quality",
        description: "Target incomplete program data",
      },
    ],
  },
  {
    label: "System",
    destinations: [
      {
        href: "/admin/errors",
        icon: "!",
        label: "Errors",
        description: "Investigate system issues",
      },
      {
        href: "/admin/settings",
        icon: "⚙",
        label: "Account",
        description: "Manage admin access",
      },
    ],
  },
];

export default function AdminNavigation({ active }: { active: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const firstLink = drawerRef.current?.querySelector<HTMLAnchorElement>("a");
    firstLink?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className={styles.header}>
      <div className={styles.identity}>
        <Link
          className={`brand ${styles.brand}`}
          href="/admin"
          aria-label="LocalPlay admin home"
          aria-current={active === "/admin" ? "page" : undefined}
        >
          <span className="brandMark">L</span>Local<span>Play</span>
        </Link>
        <span className={styles.badge}>ADMIN</span>
      </div>

      <button
        ref={menuButtonRef}
        className={styles.menuToggle}
        type="button"
        aria-expanded={menuOpen}
        aria-controls="admin-navigation-drawer"
        onClick={() => setMenuOpen((current) => !current)}
      >
        <span aria-hidden="true" className={styles.menuIcon}>
          {menuOpen ? "×" : "☰"}
        </span>
        {menuOpen ? "Close" : "Menu"}
      </button>

      <button
        className={`${styles.backdrop} ${menuOpen ? styles.backdropOpen : ""}`}
        type="button"
        aria-label="Close admin menu"
        tabIndex={menuOpen ? 0 : -1}
        onClick={closeMenu}
      />

      <div
        ref={drawerRef}
        className={`${styles.drawer} ${menuOpen ? styles.drawerOpen : ""}`}
        id="admin-navigation-drawer"
      >
        <div className={styles.drawerHeader}>
          <div>
            <span>ADMIN WORKSPACE</span>
            <strong>Choose a section</strong>
          </div>
          <button type="button" onClick={closeMenu} aria-label="Close admin menu">
            ×
          </button>
        </div>
        <nav className={styles.groups} aria-label="Admin sections">
          {destinationGroups.map((group) => (
            <section className={styles.group} key={group.label} aria-labelledby={`admin-group-${group.label.replace(" ", "-").toLowerCase()}`}>
              <h2 id={`admin-group-${group.label.replace(" ", "-").toLowerCase()}`}>{group.label}</h2>
              <div className={styles.links}>
                {group.destinations.map((item) => (
                  <Link
                    className={styles.destination}
                    href={item.href}
                    aria-current={active === item.href ? "page" : undefined}
                    onClick={closeMenu}
                    key={item.href}
                  >
                    <span className={styles.destinationIcon} aria-hidden="true">{item.icon}</span>
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.description}</small>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </nav>
        <Link className={styles.mobileViewSite} href="/" onClick={closeMenu}>
          View public site <span aria-hidden="true">↗</span>
        </Link>
      </div>

      <Link className={styles.viewSite} href="/">
        View site <span aria-hidden="true">↗</span>
      </Link>
    </header>
  );
}
