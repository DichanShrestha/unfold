"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { MavcueMark } from "@/components/marketing/brand";
import {
  RAIL_ATTR,
  RAIL_PREF_KEY,
  isToursRoute,
} from "./rail-preference";

// External store for the saved desktop rail preference. Snapshot 0 means the
// stored value has not been read yet (SSR and the hydration pass); 1 means
// collapsed and 2 means expanded. A primitive snapshot is easy for
// useSyncExternalStore to compare and keeps the first client render stable.
type RailPrefSnapshot = 0 | 1 | 2;

let railPrefReady = false;
let railPrefValue = false;
const railPrefListeners = new Set<() => void>();

function readStoredRailPreference(): boolean {
  try {
    return window.localStorage.getItem(RAIL_PREF_KEY) === "1";
  } catch {
    return false;
  }
}

function emitRailPreference() {
  for (const listener of railPrefListeners) {
    listener();
  }
}

function getRailPrefSnapshot(): RailPrefSnapshot {
  if (!railPrefReady) {
    return 0;
  }

  return railPrefValue ? 1 : 2;
}

function getServerRailPrefSnapshot(): RailPrefSnapshot {
  return 0;
}

function subscribeRailPreference(onChange: () => void): () => void {
  railPrefListeners.add(onChange);

  function onStorage(event: StorageEvent) {
    if (event.key !== null && event.key !== RAIL_PREF_KEY) {
      return;
    }

    railPrefReady = true;
    railPrefValue = readStoredRailPreference();
    emitRailPreference();
  }

  window.addEventListener("storage", onStorage);

  return () => {
    railPrefListeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function hydrateRailPreference() {
  if (railPrefReady) {
    return;
  }

  railPrefReady = true;
  railPrefValue = readStoredRailPreference();
  emitRailPreference();
}

function saveRailPreference(collapsed: boolean) {
  railPrefReady = true;
  railPrefValue = collapsed;

  try {
    window.localStorage.setItem(RAIL_PREF_KEY, collapsed ? "1" : "0");
  } catch {
    // Private mode or blocked storage: keep the in-memory choice.
  }

  emitRailPreference();
}

function RailCollapseToggle({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="dsh-rail-toggle"
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-expanded={!collapsed}
      aria-controls="dsh-sidebar"
      onClick={onToggle}
    >
      <PanelLeftOpen aria-hidden className="dsh-rail-toggle-open" />
      <PanelLeftClose aria-hidden className="dsh-rail-toggle-close" />
      <span className="dsh-sr-only">
        <span className="dsh-rail-toggle-when-collapsed">Expand sidebar</span>
        <span className="dsh-rail-toggle-when-expanded">Collapse sidebar</span>
      </span>
    </button>
  );
}

/**
 * The sidebar is the only part of the frame that needs the current route: Tours
 * always starts collapsed, other routes follow a saved choice. Keeping the
 * pathname read in this leaf lets the rest of the frame stay in the static shell.
 */
function RailRouteBoundary({ rail }: { rail: ReactNode }) {
  const pathname = usePathname();
  const toursRoute = isToursRoute(pathname);

  return (
    <RailFrame rail={rail} pathname={pathname} toursRoute={toursRoute} />
  );
}

function RailFrame({
  rail,
  pathname,
  toursRoute,
}: {
  rail: ReactNode;
  pathname: string;
  toursRoute: boolean;
}) {
  const pref = useSyncExternalStore(
    subscribeRailPreference,
    getRailPrefSnapshot,
    getServerRailPrefSnapshot,
  );
  const prefReady = pref !== 0;
  const savedCollapsed = pref === 1;

  useEffect(() => {
    hydrateRailPreference();
  }, []);

  // Tours always starts collapsed; other routes follow the saved choice. A
  // manual toggle only overrides the current path, so navigating into a tour
  // (or a new tour page) immediately returns to the route default.
  const [override, setOverride] = useState<{
    pathname: string;
    collapsed: boolean;
  } | null>(null);
  const routeCollapsed = toursRoute ? true : savedCollapsed;
  const collapsed =
    override && override.pathname === pathname
      ? override.collapsed
      : routeCollapsed;

  useEffect(() => {
    // On first load the inline script owns the attribute until the stored
    // preference has been read; after that keep <html> in sync for client
    // navigation too.
    if (!toursRoute && !prefReady) {
      return;
    }

    document.documentElement.setAttribute(
      RAIL_ATTR,
      collapsed ? "true" : "false",
    );
  }, [collapsed, toursRoute, prefReady]);

  function toggleRail() {
    const next = !collapsed;
    setOverride({ pathname, collapsed: next });

    if (!toursRoute) {
      saveRailPreference(next);
    }
  }

  return (
    <div
      className="dsh-rail-slot"
      data-collapsed={collapsed ? "true" : "false"}
    >
      <RailCollapseToggle collapsed={collapsed} onToggle={toggleRail} />
      {rail}
    </div>
  );
}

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
  // is used, without reading the pathname in the frame itself.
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
          <Suspense
            fallback={
              <div className="dsh-rail-slot" data-collapsed="false">
                <RailSkeleton />
              </div>
            }
          >
            <RailRouteBoundary rail={rail} />
          </Suspense>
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
    <aside className="dsh-rail" id="dsh-sidebar" aria-hidden>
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
