-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "periodEnd" TIMESTAMP(3),
ADD COLUMN     "periodStart" TIMESTAMP(3);

-- ============================================================
-- FACTURATION EDUAI : PROTECTION DES PERIODES DE FACTURATION
-- ============================================================

-- Une période doit avoir ses deux dates renseignées ou aucune.
ALTER TABLE "Invoice"
ADD CONSTRAINT "Invoice_billing_period_complete_check"
CHECK (
    ("periodStart" IS NULL AND "periodEnd" IS NULL)
    OR
    (
        "periodStart" IS NOT NULL
        AND "periodEnd" IS NOT NULL
        AND "periodEnd" > "periodStart"
    )
);

-- Empêcher deux factures SaaS pour le même abonnement
-- et la même période au sein d'une organisation.
CREATE UNIQUE INDEX "Invoice_saas_subscription_period_key"
ON "Invoice" (
    "tenantId",
    "saasSubscriptionId",
    "periodStart",
    "periodEnd"
)
WHERE
    "type" = 'SAAS'
    AND "saasSubscriptionId" IS NOT NULL
    AND "periodStart" IS NOT NULL
    AND "periodEnd" IS NOT NULL;

-- Empêcher deux factures Learning pour le même abonnement
-- et la même période au sein d'une organisation.
CREATE UNIQUE INDEX "Invoice_learning_subscription_period_key"
ON "Invoice" (
    "tenantId",
    "learningSubscriptionId",
    "periodStart",
    "periodEnd"
)
WHERE
    "type" = 'LEARNING'
    AND "learningSubscriptionId" IS NOT NULL
    AND "periodStart" IS NOT NULL
    AND "periodEnd" IS NOT NULL;