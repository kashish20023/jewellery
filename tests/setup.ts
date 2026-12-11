/**
 * Test isolation: the suites are written against the in-memory fallbacks
 * (orders, reservations, fixtures). Point Prisma at a closed local port so
 * every DB call fails fast and deterministically instead of mutating the
 * developer's live database. Set TEST_DATABASE_URL to run against a real,
 * disposable Postgres instead.
 */
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || "postgresql://test:test@127.0.0.1:1/chudiwalas_test?connect_timeout=1";

import "@testing-library/jest-dom/vitest";

// Resilient in-memory localStorage shim for jsdom environments
if (typeof window !== "undefined") {
  let store: Record<string, string> = {};

  const storageMock = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
    get length() {
      return Object.keys(store).length;
    },
  };

  try {
    if (!window.localStorage || typeof window.localStorage.getItem !== "function") {
      Object.defineProperty(window, "localStorage", {
        value: storageMock,
        configurable: true,
        enumerable: true,
        writable: true,
      });
    }
  } catch {
    // If window.localStorage is read-only, patch global
    (window as any).localStorage = storageMock;
  }
}

/**
 * jsdom ships no IntersectionObserver, which the scroll-reveal wrappers in
 * src/components/motion/ rely on. The stub reports every observed element as
 * in view immediately, so a component under test renders in its finished state
 * instead of waiting for a viewport event that can never arrive.
 */
if (typeof window !== "undefined" && !("IntersectionObserver" in window)) {
  class IntersectionObserverStub implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = "";
    readonly thresholds: ReadonlyArray<number> = [0];

    constructor(private readonly callback: IntersectionObserverCallback) {}

    observe(target: Element) {
      this.callback(
        [{ isIntersecting: true, intersectionRatio: 1, target } as IntersectionObserverEntry],
        this
      );
    }

    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver =
    IntersectionObserverStub;
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver =
    IntersectionObserverStub;
}
