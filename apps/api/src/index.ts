import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import type { AppEnv } from "./env";
import { requireAuth } from "./middleware/auth";
import { resolveTenant } from "./middleware/tenant-router";
import { entriesRoute } from "./routes/entries";
import { accountsRoute } from "./routes/accounts";
import { journalsRoute } from "./routes/journals";
import { reportsRoute } from "./routes/reports";
import { orgsRoute } from "./routes/orgs";
import { authRoute } from "./routes/auth";
import { ediRoute } from "./routes/edi";
import { bankRoute } from "./routes/bank";
import { importsRoute } from "./routes/imports";
import { handleEdiQueue, type EdiQueueMessage } from "./queues/edi-consumer";
import { handleImportQueue, type ImportQueueMessage } from "./queues/import-consumer";

const base = new Hono<AppEnv>();

base.use("*", logger());
base.use("*", secureHeaders());

base.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      const allowed = (c.env.ALLOWED_ORIGINS || "http://localhost:5173")
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean);
      if (!origin) return allowed[0] ?? "";
      return allowed.includes(origin) ? origin : "";
    },
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Kessef-Org-Id"],
    credentials: true,
    maxAge: 600,
  }),
);

// Control-plane routes: auth only (no tenant DB needed)
base.route("/api/auth", authRoute);
base.route("/api/orgs", orgsRoute);

// Tenant-plane routes: session + membership + tenant D1 binding
base.use("/api/ledger/*", requireAuth, resolveTenant);

const app = base
  .get("/health", (c) => c.json({ ok: true, service: "kessef-api", timestamp: Date.now() }))
  .route("/api/ledger/entries", entriesRoute)
  .route("/api/ledger/accounts", accountsRoute)
  .route("/api/ledger/journals", journalsRoute)
  .route("/api/ledger/reports", reportsRoute)
  .route("/api/ledger/edi", ediRoute)
  .route("/api/ledger/bank", bankRoute)
  .route("/api/ledger/imports", importsRoute);

app.onError((err, c) => {
  console.error("Unhandled Worker error:", err);
  return c.json({ code: "INTERNAL_ERROR", message: "Unexpected server error." }, 500);
});

app.notFound((c) => c.json({ code: "NOT_FOUND", message: "Route not found." }, 404));

export type AppType = typeof app;

/** Same Worker serves HTTP + queue consumers (EDI + bulk import). */
export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<unknown>, env: AppEnv["Bindings"]) {
    if (batch.queue === "kessef-import-jobs") {
      await handleImportQueue(batch as MessageBatch<ImportQueueMessage>, env);
    } else {
      await handleEdiQueue(batch as MessageBatch<EdiQueueMessage>, env);
    }
  },
};
