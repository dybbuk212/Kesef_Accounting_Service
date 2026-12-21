import { createMiddleware } from "hono/factory";
import { eq, and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { memberships, organizations } from "@kessef/db/control";
import { isD1Binding, type AppEnv, type OrgRole } from "../env";

type CachedTenantRoute = {
  d1BindingName: string;
  status: "active" | "suspended" | "archived";
  role: OrgRole;
};

/**
 * Resolve the active company on every request:
 * X-Kessef-Org-Id header (or session.activeOrgId) -> membership check in CONTROL_DB
 * -> KV cache (5 min) -> bind c.env[<d1BindingName>] as the tenant ledger DB.
 */
export const resolveTenant = createMiddleware<AppEnv>(async (c, next) => {
  const userId = c.get("userId");
  const orgId = c.get("activeOrgId");

  if (!orgId) {
    return c.json(
      { code: "ORG_REQUIRED", message: "Select an active organization or send the X-Kessef-Org-Id header." },
      400,
    );
  }

  const cacheKey = `tenant-route:${userId}:${orgId}`;
  let route: CachedTenantRoute | null = null;
  try {
    route = await c.env.TENANT_CACHE.get<CachedTenantRoute>(cacheKey, "json");
  } catch {
    route = null; // KV unavailable (local dev) — fall through to DB
  }

  if (!route) {
    const controlDb = drizzle(c.env.CONTROL_DB);
    const [row] = await controlDb
      .select({
        d1BindingName: organizations.d1BindingName,
        status: organizations.status,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(organizations, eq(memberships.orgId, organizations.id))
      .where(and(eq(memberships.userId, userId), eq(memberships.orgId, orgId)))
      .limit(1);

    if (!row) {
      return c.json({ code: "ORG_ACCESS_DENIED", message: "You do not have access to this organization." }, 403);
    }
    route = row as CachedTenantRoute;
    try {
      await c.env.TENANT_CACHE.put(cacheKey, JSON.stringify(route), { expirationTtl: 300 });
    } catch {
      /* cache is best-effort */
    }
  }

  if (route.status !== "active") {
    return c.json({ code: "ORG_INACTIVE", message: "This organization is suspended or archived." }, 403);
  }

  const binding = c.env[route.d1BindingName];
  if (!isD1Binding(binding)) {
    return c.json(
      { code: "TENANT_BINDING_MISSING", message: `D1 binding "${route.d1BindingName}" is not configured on this Worker.` },
      500,
    );
  }

  c.set("orgRole", route.role);
  c.set("tenantDb", binding);
  await next();
});

/** Invalidate the KV routing cache when memberships/org status change. */
export async function invalidateTenantRoute(env: AppEnv["Bindings"], userId: string, orgId: string): Promise<void> {
  try {
    await env.TENANT_CACHE.delete(`tenant-route:${userId}:${orgId}`);
  } catch {
    /* best-effort */
  }
}
