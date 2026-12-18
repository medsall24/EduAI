import { createHmac } from "node:crypto";
import rateLimit, {
  MemoryStore,
  type ClientRateLimitInfo,
  type Options,
  type Store,
} from "express-rate-limit";
import type { RequestHandler } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { normalizeLocale } from "../modules/i18n/i18n.config.js";
import { translate } from "../modules/i18n/i18n.service.js";

export type RateLimitStoreMode = "memory" | "postgres";
export type StoreFailurePolicy = "open" | "closed";

export class RateLimitStoreUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Shared rate limit storage is unavailable", { cause });
    this.name = "RateLimitStoreUnavailableError";
  }
}

export function getRateLimitStoreMode(
  env: NodeJS.ProcessEnv = process.env,
): RateLimitStoreMode {
  const mode = env["RATE_LIMIT_STORE"]?.trim().toLowerCase();
  if (mode === "memory" || mode === "postgres") return mode;
  throw new Error(
    "RATE_LIMIT_STORE must be explicitly set to 'memory' or 'postgres'",
  );
}

export function getRateLimitNamespace(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const namespace = env["RATE_LIMIT_NAMESPACE"]?.trim() || "eduai";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,63}$/.test(namespace)) {
    throw new Error("RATE_LIMIT_NAMESPACE must be 1-64 safe characters");
  }
  return namespace;
}

export function getRateLimitHashSecret(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const secret = env["RATE_LIMIT_HASH_SECRET"];
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("RATE_LIMIT_HASH_SECRET must contain at least 32 bytes");
  }
  return secret;
}

export function getTrustProxySetting(
  env: NodeJS.ProcessEnv = process.env,
): false | number {
  const configured = env["TRUST_PROXY_HOPS"]?.trim();
  if (!configured) return false;
  if (!/^[1-9]\d*$/.test(configured)) {
    throw new Error("TRUST_PROXY_HOPS must be a positive integer");
  }
  const hops = Number(configured);
  if (!Number.isSafeInteger(hops) || hops > 10) {
    throw new Error("TRUST_PROXY_HOPS must be between 1 and 10");
  }
  return hops;
}

export function hashRateLimitKey(
  namespace: string,
  key: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`${namespace}\0${key}`)
    .digest("hex");
}

type CounterRow = { totalHits: number; resetAt: Date };
type CounterDatabase = {
  $queryRaw<T = unknown>(query: TemplateStringsArray | Prisma.Sql): Promise<T>;
  $executeRaw(query: TemplateStringsArray | Prisma.Sql): Promise<number>;
};

/** PostgreSQL-backed atomic counter store shared by all backend instances. */
export class PostgresRateLimitStore implements Store {
  readonly localKeys = false;
  readonly prefix: string;
  private windowMs = 60_000;
  private readonly namespace: string;
  private readonly database: CounterDatabase;

  private readonly hashSecret: string;

  constructor(
    namespace: string,
    hashSecret: string,
    database: CounterDatabase = prisma,
  ) {
    this.namespace = namespace;
    this.prefix = `${namespace}:`;
    this.database = database;
    this.hashSecret = hashSecret;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const keyHash = hashRateLimitKey(this.namespace, key, this.hashSecret);
    try {
      const rows = await this.database.$queryRaw<CounterRow[]>(Prisma.sql`
        INSERT INTO "RateLimitCounter" ("namespace", "keyHash", "totalHits", "resetAt", "updatedAt")
        VALUES (${this.namespace}, ${keyHash}, 1, NOW() + (${this.windowMs} * INTERVAL '1 millisecond'), NOW())
        ON CONFLICT ("namespace", "keyHash") DO UPDATE SET
          "totalHits" = CASE
            WHEN "RateLimitCounter"."resetAt" <= NOW() THEN 1
            ELSE "RateLimitCounter"."totalHits" + 1
          END,
          "resetAt" = CASE
            WHEN "RateLimitCounter"."resetAt" <= NOW()
              THEN NOW() + (${this.windowMs} * INTERVAL '1 millisecond')
            ELSE "RateLimitCounter"."resetAt"
          END,
          "updatedAt" = NOW()
        RETURNING "totalHits", "resetAt"
      `);
      const row = rows[0];
      if (!row) throw new Error("Rate limit counter upsert returned no row");
      void this.cleanExpiredCounters();
      return { totalHits: Number(row.totalHits), resetTime: new Date(row.resetAt) };
    } catch (error) {
      throw new RateLimitStoreUnavailableError(error);
    }
  }

  async decrement(key: string): Promise<void> {
    try {
      await this.database.$executeRaw(Prisma.sql`
        UPDATE "RateLimitCounter"
        SET "totalHits" = GREATEST("totalHits" - 1, 0), "updatedAt" = NOW()
        WHERE "namespace" = ${this.namespace}
          AND "keyHash" = ${hashRateLimitKey(this.namespace, key, this.hashSecret)}
      `);
    } catch (error) {
      // A failed decrement conservatively leaves the counter high; it cannot grant extra requests.
      console.warn("Rate limit counter decrement failed");
    }
  }

  async resetKey(key: string): Promise<void> {
    try {
      await this.database.$executeRaw(Prisma.sql`
        DELETE FROM "RateLimitCounter"
        WHERE "namespace" = ${this.namespace}
          AND "keyHash" = ${hashRateLimitKey(this.namespace, key, this.hashSecret)}
      `);
    } catch (error) {
      throw new RateLimitStoreUnavailableError(error);
    }
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    try {
      const rows = await this.database.$queryRaw<CounterRow[]>(Prisma.sql`
        SELECT "totalHits", "resetAt" FROM "RateLimitCounter"
        WHERE "namespace" = ${this.namespace}
          AND "keyHash" = ${hashRateLimitKey(this.namespace, key, this.hashSecret)}
          AND "resetAt" > NOW()
      `);
      const row = rows[0];
      return row
        ? { totalHits: Number(row.totalHits), resetTime: new Date(row.resetAt) }
        : undefined;
    } catch (error) {
      throw new RateLimitStoreUnavailableError(error);
    }
  }

  private async cleanExpiredCounters(): Promise<void> {
    if (Date.now() - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
    lastCleanupAt = Date.now();
    try {
      await this.database.$executeRaw(Prisma.sql`
        DELETE FROM "RateLimitCounter"
        WHERE ctid IN (
          SELECT ctid FROM "RateLimitCounter"
          WHERE "resetAt" <= NOW()
          ORDER BY "resetAt"
          LIMIT 500
        )
      `);
    } catch (error) {
      // Cleanup is best-effort and must not override the atomic counter result.
      console.warn("Expired rate limit counter cleanup failed");
    }
  }
}

let lastCleanupAt = 0;
const CLEANUP_INTERVAL_MS = 60_000;

export function createRateLimitStore(name: string): Store {
  const mode = getRateLimitStoreMode();
  if (mode === "memory") return new MemoryStore();
  return new PostgresRateLimitStore(
    `${getRateLimitNamespace()}:${name}`,
    getRateLimitHashSecret(),
  );
}

function failClosedOnStoreError(
  limiter: RequestHandler,
): RequestHandler {
  return (req, res, next) => {
    limiter(req, res, (error?: unknown) => {
      if (error instanceof RateLimitStoreUnavailableError) {
        const locale = normalizeLocale(
          typeof res.locals.locale === "string" ? res.locals.locale : undefined,
        );
        res.status(503).json({
          success: false,
          message: translate("common.serverError", locale),
        });
        return;
      }
      next(error);
    });
  };
}

export function createRateLimiter(
  name: string,
  options: Partial<Options>,
  failurePolicy: StoreFailurePolicy = "closed",
  storeOverride?: Store,
): RequestHandler {
  const limiter = rateLimit({
    ...options,
    store: storeOverride ?? createRateLimitStore(name),
    passOnStoreError: failurePolicy === "open",
  });
  return failurePolicy === "closed" ? failClosedOnStoreError(limiter) : limiter;
}
