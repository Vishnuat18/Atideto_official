import React, { type ComponentType } from 'react';

const CHUNK_RELOAD_META_KEY = 'atideto_chunk_reload_meta';
const CHUNK_RELOAD_WINDOW_MS = 12_000;
const CHUNK_RELOAD_MAX_ATTEMPTS = 2;

/**
 * Returns true when an error comes from a stale JS chunk, Vite dep optimization invalidation,
 * or a mismatched duplicate React/React-Router module graph during dev/deploy updates.
 */
export function isChunkLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === 'string'
        ? err
        : String(err || '');
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Outdated Optimize Dep|Unable to preload CSS|Cannot read properties of null \(reading 'use(?:Context|State|Effect|Memo|Callback|Ref|LayoutEffect|Reducer)'\)|Cannot destructure property 'basename' of '?(?:React\d*\.)?useContext\([^)]*\)'? as it is null|reading 'basename'/i.test(
    msg
  );
}

/**
 * Reloads safely when a stale chunk or Vite dep hash mismatch blocks rendering,
 * allowing up to 2 quick recoveries within 12s without risking an infinite loop.
 */
export function triggerChunkReloadIfSafe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    let count = 0;
    const raw = sessionStorage.getItem(CHUNK_RELOAD_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.ts === 'number' && now - parsed.ts < CHUNK_RELOAD_WINDOW_MS) {
        count = Number(parsed.count || 0);
      }
    }
    if (count >= CHUNK_RELOAD_MAX_ATTEMPTS) {
      return false;
    }
    sessionStorage.setItem(
      CHUNK_RELOAD_META_KEY,
      JSON.stringify({ ts: now, count: count + 1 })
    );
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function clearChunkReloadGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_META_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * React.lazy wrapper that retries transient dynamic-import failures before surfacing an error.
 */
export function lazyWithRetry<TProps = Record<string, unknown>>(
  factory: () => Promise<{ default: ComponentType<TProps> }>
): React.LazyExoticComponent<ComponentType<TProps>> {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await factory();
      } catch (secondErr) {
        if (isChunkLoadError(secondErr) && triggerChunkReloadIfSafe()) {
          // Keep Suspense fallback visible while browser reloads the fresh bundle.
          return new Promise<{ default: ComponentType<TProps> }>(() => {});
        }
        throw secondErr;
      }
    }
  });
}
