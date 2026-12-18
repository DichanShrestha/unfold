export const RAIL_PREF_KEY = "mavcue:sidebar-collapsed";
export const RAIL_ATTR = "data-sidebar-collapsed";

/** Whether the route is the Tours list or a tour editor. */
export function isToursRoute(pathname: string | null | undefined): boolean {
  if (!pathname) {
    return false;
  }

  const [, area, projects, projectId, section] = pathname.split("/");

  return (
    area === "dashboard" &&
    projects === "projects" &&
    Boolean(projectId) &&
    (section === "tours" || section === "flows")
  );
}

/**
 * Runs before first paint so the stored sidebar choice never flashes on the
 * dashboard. It only writes a data attribute on <html> that CSS reads; React
 * owns everything inside the app shell.
 */
export const RAIL_PREF_SCRIPT = `(function(){try{var p=location.pathname.split("/");var t=p[1]==="dashboard"&&p[2]==="projects"&&!!p[3]&&(p[4]==="tours"||p[4]==="flows");var s=window.localStorage.getItem("${RAIL_PREF_KEY}")==="1";document.documentElement.setAttribute("${RAIL_ATTR}",t||s?"true":"false");}catch(e){document.documentElement.setAttribute("${RAIL_ATTR}","false");}})();`;
