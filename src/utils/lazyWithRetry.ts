import React, { type ComponentType } from 'react';

const CHUNK_RELOAD_KEY = 'atideto_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

/**
 * Returns true when an error comes from a stale JS chunk or Vite dep optimization invalidation.
 */
export function isChunkLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === 'string'
        ? err
        : String(err || '');
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|Outdated Optimize Dep|Unable to preload CSS|Cannot read properties of null \(reading 'use(?:Context|State|Effect|Memo|Callback|Ref|LayoutEffect|Reducer)'\)/i.test(
    msg
  );
}

/**
 * Reloads once within the cooldown window when a stale chunk blocks navigation.
 */
export function triggerChunkReloadIfSafe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (last && now - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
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
