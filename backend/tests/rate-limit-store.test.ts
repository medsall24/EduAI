import { describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { Prisma } from "../src/generated/prisma/client.js";
import {
  PostgresRateLimitStore,
  RateLimitStoreUnavailableError,
  createRateLimiter,
  getRateLimitNamespace,
  getRateLimitHashSecret,
  getRateLimitStoreMode,
  getTrustProxySetting,
  hashRateLimitKey,
} from "../src/middlewares/rate-limit-store.js";

function queryParts(query: Prisma.Sql): string {
  return query.sql.replace(/\s+/g, " ").trim();
}

describe("rate limit storage configuration", () => {
  it("requires an explicit store mode", () => {
    expect(() => getRateLimitStoreMode({})).toThrow("must be explicitly set");
    expect(getRateLimitStoreMode({ RATE_LIMIT_STORE: "memory" })).toBe("memory");
    expect(getRateLimitStoreMode({ RATE_LIMIT_STORE: "postgres" })).toBe("postgres");
    expect(() => getRateLimitStoreMode({ RATE_LIMIT_STORE: "redis" })).toThrow();
    expect(() => getRateLimitHashSecret({})).toThrow();
    expect(getRateLimitHashSecret({ RATE_LIMIT_HASH_SECRET: "a".repeat(32) })).toBe("a".repeat(32));
  });

  it("validates namespaces and supplies a stable default", () => {
    expect(getRateLimitNamespace({})).toBe("eduai");
    expect(getRateLimitNamespace({ RATE_LIMIT_NAMESPACE: "production-eu" })).toBe("production-eu");
    expect(() => getRateLimitNamespace({ RATE_LIMIT_NAMESPACE: "prod/../other" })).toThrow();
  });

  it("only enables proxy trust for an explicit bounded hop count", () => {
    expect(getTrustProxySetting({})).toBe(false);
    expect(getTrustProxySetting({ TRUST_PROXY_HOPS: "2" })).toBe(2);
    for (const value of ["true", "0", "11", "1.5"]) {
      expect(() => getTrustProxySetting({ TRUST_PROXY_HOPS: value })).toThrow();
    }
  });

  it("keeps forwarded client addresses untrusted unless a hop count is set", async () => {
    const withoutTrust = express();
    withoutTrust.set("trust proxy", getTrustProxySetting({}));
    withoutTrust.get("/ip", (req, res) => res.json({ ip: req.ip }));
    const untrusted = await request(withoutTrust)
      .get("/ip")
      .set("X-Forwarded-For", "198.51.100.25");

    const withTrust = express();
    withTrust.set("trust proxy", getTrustProxySetting({ TRUST_PROXY_HOPS: "1" }));
    withTrust.get("/ip", (req, res) => res.json({ ip: req.ip }));
    const trusted = await request(withTrust)
      .get("/ip")
      .set("X-Forwarded-For", "198.51.100.25");

    expect(untrusted.body.ip).not.toBe("198.51.100.25");
    expect(trusted.body.ip).toBe("198.51.100.25");
  });

  it("hashes identifiers and separates namespaces", () => {
    const secret = "test-secret-value-that-is-at-least-32-bytes";
    const first = hashRateLimitKey("eduai:login", "203.0.113.1", secret);
    expect(first).not.toContain("203.0.113.1");
    expect(hashRateLimitKey("eduai:login", "203.0.113.1", secret)).toBe(first);
    expect(hashRateLimitKey("eduai:register", "203.0.113.1", secret)).not.toBe(first);
    expect(hashRateLimitKey("eduai:login", "203.0.113.1", `${secret}-rotated`)).not.toBe(first);
  });
});

describe("PostgreSQL rate limit store", () => {
  it("uses atomic fixed-window upserts and returns the shared count", async () => {
    const resetAt = new Date("2030-01-01T00:01:00.000Z");
    const queryRaw = vi.fn().mockResolvedValue([{ totalHits: 2, resetAt }]);
    const executeRaw = vi.fn().mockResolvedValue(0);
    const database = { $queryRaw: queryRaw, $executeRaw: executeRaw };
    const store = new PostgresRateLimitStore(
      "eduai:auth-login",
      "rate-limit-test-secret-32-bytes-min",
      database,
    );
    store.init({ windowMs: 60_000 } as never);

    const result = await store.increment("203.0.113.1");
    const query = queryRaw.mock.calls[0]?.[0] as Prisma.Sql;

    expect(result).toEqual({ totalHits: 2, resetTime: resetAt });
    expect(queryParts(query)).toContain("ON CONFLICT (\"namespace\", \"keyHash\") DO UPDATE");
    expect(queryParts(query)).toContain("WHEN \"RateLimitCounter\".\"resetAt\" <= NOW() THEN 1");
    expect(query.values).toContain(60_000);
    expect(query.values).toContain("eduai:auth-login");
    expect(query.values).not.toContain("203.0.113.1");
    expect(store.localKeys).toBe(false);
  });

  it("uses namespace and hashed key on independent counter operations", async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ totalHits: 1, resetAt: new Date() }]);
    const database = { $queryRaw: queryRaw, $executeRaw: vi.fn().mockResolvedValue(1) };
    const secret = "rate-limit-test-secret-32-bytes-min";
    const first = new PostgresRateLimitStore("tenant-a:ai", secret, database);
    const second = new PostgresRateLimitStore("tenant-b:ai", secret, database);
    await first.increment("tenant:user");
    await second.increment("tenant:user");

    expect((queryRaw.mock.calls[0]?.[0] as Prisma.Sql).values[0]).toBe("tenant-a:ai");
    expect((queryRaw.mock.calls[1]?.[0] as Prisma.Sql).values[0]).toBe("tenant-b:ai");
    expect((queryRaw.mock.calls[0]?.[0] as Prisma.Sql).values[1]).not.toBe(
      (queryRaw.mock.calls[1]?.[0] as Prisma.Sql).values[1],
    );
  });

  it("reports shared-store errors as typed unavailable errors", async () => {
    const store = new PostgresRateLimitStore(
      "eduai:test",
      "rate-limit-test-secret-32-bytes-min",
      {
      $queryRaw: vi.fn().mockRejectedValue(new Error("database offline")),
      $executeRaw: vi.fn(),
      },
    );
    await expect(store.increment("user")).rejects.toBeInstanceOf(
      RateLimitStoreUnavailableError,
    );
  });

  it("fails closed on sensitive limiter storage errors", async () => {
    const app = express();
    const brokenStore = {
      increment: vi.fn().mockRejectedValue(new RateLimitStoreUnavailableError("offline")),
      decrement: vi.fn(),
      resetKey: vi.fn(),
    };
    app.get(
      "/sensitive",
      createRateLimiter(
        "test-fail-closed",
        { windowMs: 60_000, limit: 5 },
        "closed",
        brokenStore,
      ),
      (_req, res) => res.sendStatus(200),
    );
    const response = await request(app).get("/sensitive");
    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
  });

  it("lets the general limiter pass requests when shared storage is unavailable", async () => {
    const app = express();
    const brokenStore = {
      increment: vi.fn().mockRejectedValue(new RateLimitStoreUnavailableError("offline")),
      decrement: vi.fn(),
      resetKey: vi.fn(),
    };
    app.get(
      "/general",
      createRateLimiter(
        "test-global-open",
        { windowMs: 60_000, limit: 5 },
        "open",
        brokenStore,
      ),
      (_req, res) => res.sendStatus(200),
    );
    expect((await request(app).get("/general")).status).toBe(200);
  });
});
