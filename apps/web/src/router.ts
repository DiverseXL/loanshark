// Hash routing for the product shell.
//
// Hash routing is used instead of the History API because the built page is
// static and may be served from any path. Routes:
//   #/                 the landing page
//   #/privacy          the full privacy reference (one row per action)
//   #/overview         the role-aware dashboard
//   #/requests         negotiations not yet on chain (the Requests tab of Loans)
//   #/setup            wallet, seal account and negotiation setup
//   #/loans            the loan list
//   #/loans/:id        one loan, role-aware (or a negotiation by requestId)
//   #/diagnostics      the existing technical panels
//   #/readiness        read-only deployment readiness
//
// No router dependency is added. This is the whole implementation.

import { useEffect, useState } from "react";

export type Route =
  | { readonly name: "landing" }
  | { readonly name: "privacy" }
  | { readonly name: "overview" }
  | { readonly name: "requests" }
  | { readonly name: "setup" }
  | { readonly name: "loans" }
  | { readonly name: "loan"; readonly loanId: string }
  | { readonly name: "diagnostics" }
  | { readonly name: "readiness" };

/** The sidebar's entries, in display order. Overview is the dashboard at #/overview. */
export const ROUTES: ReadonlyArray<{ readonly hash: string; readonly label: string }> = [
  { hash: "#/overview", label: "Home" },
  { hash: "#/loans", label: "Loans" },
  { hash: "#/setup", label: "Setup" },
  { hash: "#/diagnostics", label: "Diagnostics" },
  { hash: "#/readiness", label: "Readiness" },
  { hash: "#/privacy", label: "Privacy details" },
];

/** Parses a location hash into a route. An unknown hash is the landing route. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, "").replace(/\/+$/, "");
  if (path === "") return { name: "landing" };
  if (path === "/privacy") return { name: "privacy" };
  if (path === "/overview" || path === "/home") return { name: "overview" };
  if (path === "/requests") return { name: "requests" };
  if (path === "/setup") return { name: "setup" };
  if (path === "/loans") return { name: "loans" };
  if (path === "/diagnostics") return { name: "diagnostics" };
  if (path === "/readiness") return { name: "readiness" };
  const loan = /^\/loans\/([^/]+)$/.exec(path);
  if (loan !== null && loan[1] !== undefined) {
    return { name: "loan", loanId: decodeURIComponent(loan[1]) };
  }
  return { name: "landing" };
}

/** The href for a loan. One place builds it, so links cannot drift. */
export function loanHref(loanId: string): string {
  return `#/loans/${encodeURIComponent(loanId)}`;
}

/** The shell's active key for a route. */
export function activeNav(route: Route): string {
  if (route.name === "loan") return "loans";
  if (route.name === "landing" || route.name === "privacy") return "landing";
  return route.name;
}

/**
 * Reads the current route and re-renders on `hashchange`. The listener is
 * removed on unmount; no timer and no websocket.
 */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() =>
    parseHash(typeof window === "undefined" ? "" : window.location.hash),
  );
  useEffect(() => {
    const onChange = (): void => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
