CREATE TABLE "RateLimitCounter" (
    "namespace" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "totalHits" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitCounter_pkey" PRIMARY KEY ("namespace", "keyHash"),
    CONSTRAINT "RateLimitCounter_totalHits_check" CHECK ("totalHits" >= 0)
);

CREATE INDEX "RateLimitCounter_resetAt_idx" ON "RateLimitCounter"("resetAt");
