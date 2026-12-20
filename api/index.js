import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const appHandler = require('../server/server.cjs');

/**
 * Reconstruct the original /api/* pathname if a Vercel rewrite forwarded
 * /api/(.*) -> /api/index?__path=$1 instead of preserving req.url.
 */
function normalizeVercelRequestUrl(req) {
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const rewritePath = parsed.searchParams.get('__path');
    const isRewrittenBase = parsed.pathname === '/api/index' || parsed.pathname === '/api/index.js';
    if (rewritePath !== null) {
      parsed.searchParams.delete('__path');
      if (isRewrittenBase) {
        const cleanSegment = String(rewritePath).replace(/^\/+/, '');
        const search = parsed.searchParams.toString();
        req.url = `/api/${cleanSegment}${search ? `?${search}` : ''}`;
      }
    }
  } catch {
    /* keep original req.url */
  }
}

export default async function handler(req, res) {
  normalizeVercelRequestUrl(req);
  return appHandler(req, res);
}
