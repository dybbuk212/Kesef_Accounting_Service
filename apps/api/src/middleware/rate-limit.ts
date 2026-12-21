import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";

/**
 * Lightweight in-isolate rate limiter for auth endpoints.
 * In production, prefer Cloudflare Rate Limiting bindings / WAF rules in front
 * of /api/auth/* — this is a second, application-level guard.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(opts: { limit: number; windowMs: number; keyPrefix: string }) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? "unknown";
    const key = `${opts.keyPrefix}:${ip}:${c.req.path}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > opts.limit) {
      return c.json({ code: "RATE_LIMITED", message: "Too many attempts. Try again later." }, 429);
    }
    await next();
  });
}
