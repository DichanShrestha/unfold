"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Menu, X } from "lucide-react";
import { MavcueMark } from "@/components/marketing/brand";

/**
 * The workspace frame: a fixed rail on desktop and the same rail in a drawer
 * below 900px. Layouts hand in their own rail, so the frame never needs to know
 * whether it is showing the workspace or a single project.
 */
export function AppFrame({
  rail,
  children,
}: {
  rail: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  // The drawer belongs to one page. Close it whenever a link or form inside it
  // is used, without reading the pathname (which would block prerendering).
  function onDrawerClick(event: MouseEvent<HTMLDivElement>) {
    if (!open) {
      return;
    }

    if ((event.target as HTMLElement).closest("a, button")) {
      setOpen(false);
    }
  }

  useEffect(() => {
    if (!open) {
      if (wasOpen.current) {
        wasOpen.current = false;
        menuRef.current?.focus();
      }
      return;
    }

    wasOpen.current = true;
    closeRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusable =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const drawer = drawerRef.current;

      if (!drawer) {
        return;
      }

      const nodes = Array.from(
        drawer.querySelectorAll<HTMLElement>(focusable),
      ).filter((node) => node.offsetParent !== null);
      const first = nodes[0];
      const last = nodes.at(-1);

      if (!first || !last) {
        return;
      }

      const activeInside = drawer.contains(document.activeElement);

      if (event.shiftKey && (!activeInside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (!activeInside || document.activeElement === last)
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <div className="dsh-app">
      <header className="dsh-mobilebar" inert={open}>
        <button
          ref={menuRef}
          type="button"
          className="dsh-mobilebar-menu"
          aria-label="Open navigation"
          aria-expanded={open}
          aria-controls="dsh-rail"
          onClick={() => setOpen(true)}
        >
          <Menu aria-hidden />
        </button>
        <Link href="/dashboard" className="dsh-mobilebar-brand">
          <MavcueMark className="dsh-brand-mark" />
          <span>Mavcue</span>
        </Link>
      </header>

      <div
        id="dsh-rail"
        className={`dsh-rail-shell${open ? " is-open" : ""}`}
      >
        <button
          type="button"
          className="dsh-scrim"
          aria-label="Close navigation"
          tabIndex={open ? 0 : -1}
          onClick={() => setOpen(false)}
        />
        <div className="dsh-rail-drawer" ref={drawerRef} onClick={onDrawerClick}>
          <button
            ref={closeRef}
            type="button"
            className="dsh-drawer-close"
            aria-label="Close navigation"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <X aria-hidden />
          </button>
          {rail}
        </div>
      </div>

      <main className="dsh-content" inert={open}>
        {children}
      </main>
    </div>
  );
}

/** Placeholder while the rail's workspace or project query resolves. */
export function RailSkeleton() {
  return (
    <aside className="dsh-rail" aria-hidden>
      <span className="dsh-rail-brand">
        <MavcueMark className="dsh-brand-mark" />
        <span>Mavcue</span>
      </span>
      <div className="dsh-ws">
        <span className="dsh-skel" style={{ width: 32, height: 32, borderRadius: 8 }} />
        <span className="dsh-ws-copy">
          <span className="dsh-skel" style={{ display: "block", width: 96, height: 9 }} />
          <span
            className="dsh-skel"
            style={{ display: "block", width: 64, height: 7, marginTop: 6 }}
          />
        </span>
      </div>
      <div className="dsh-rail-nav">
        <span className="dsh-skel" style={{ display: "block", width: 50, height: 7, margin: "18px 9px 10px" }} />
        {[0, 1].map((index) => (
          <span
            key={index}
            className="dsh-skel"
            style={{ display: "block", height: 34, marginTop: 2 }}
          />
        ))}
        <span
          className="dsh-skel"
          style={{ display: "block", height: 34, marginTop: 22 }}
        />
      </div>
    </aside>
  );
}
