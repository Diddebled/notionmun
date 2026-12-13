import { lazy } from "react";

const loaders = new Map();

// Both paths reuse the same import. An unsuccessful speculative request
// shouldn't prevent the real navigation from trying again.
export function lazyPage(path, load) {
  let pending;
  function request() {
    pending ??= load().catch((error) => {
      pending = null;
      throw error;
    });
    return pending;
  }
  loaders.set(path, request);
  return lazy(request);
}

export function preloadPage(path) {
  if (navigator.connection?.saveData) return;
  loaders.get(path)?.().catch(() => {});
}

export function warmChairPages() {
  const connection = navigator.connection;
  if (connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType)) return;
  const warm = () => ["/session", "/rollcall", "/motion", "/vote"].forEach(preloadPage);
  if (window.requestIdleCallback) {
    const id = window.requestIdleCallback(warm);
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(warm, 500);
  return () => window.clearTimeout(id);
}
