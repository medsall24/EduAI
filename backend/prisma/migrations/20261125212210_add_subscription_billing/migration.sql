-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "InvoiceType" AS ENUM ('SAAS', 'LEARNING');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REFUNDED', 'CANCELLED');

-- CreateTable
CREATE TABLE "SaaSPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "features" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaaSPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaaSPlanPrice" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "interval" "BillingInterval" NOT NULL,
    "intervalCount" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaaSPlanPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningPlan" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "features" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningPlanPrice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "interval" "BillingInterval" NOT NULL,
    "intervalCount" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningPlanPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaaSSubscription" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "priceId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "amountSnapshot" DECIMAL(12,2) NOT NULL,
    "currencySnapshot" VARCHAR(3) NOT NULL,
    "intervalSnapshot" "BillingInterval" NOT NULL,
    "intervalCount" INTEGER NOT NULL,
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaaSSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningSubscription" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "priceId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "amountSnapshot" DECIMAL(12,2) NOT NULL,
    "currencySnapshot" VARCHAR(3) NOT NULL,
    "intervalSnapshot" "BillingInterval" NOT NULL,
    "intervalCount" INTEGER NOT NULL,
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "type" "InvoiceType" NOT NULL,
    "saasSubscriptionId" TEXT,
    "learningSubscriptionId" TEXT,
    "userId" TEXT,
    "customerNameSnapshot" TEXT NOT NULL,
    "customerEmailSnapshot" TEXT,
    "billingAddressSnapshot" JSONB,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issuedAt" TIMESTAMP(3),
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentMethodId" TEXT,
    "providerCode" TEXT,
    "providerReference" TEXT,
    "idempotencyKey" TEXT,
    "failureReason" TEXT,
    "paidAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SaaSPlan_isActive_isArchived_idx" ON "SaaSPlan"("isActive", "isArchived");

-- CreateIndex
CREATE INDEX "SaaSPlanPrice_planId_isActive_idx" ON "SaaSPlanPrice"("planId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SaaSPlanPrice_planId_id_key" ON "SaaSPlanPrice"("planId", "id");

-- CreateIndex
CREATE INDEX "LearningPlan_tenantId_isActive_isArchived_idx" ON "LearningPlan"("tenantId", "isActive", "isArchived");

-- CreateIndex
CREATE UNIQUE INDEX "LearningPlan_tenantId_id_key" ON "LearningPlan"("tenantId", "id");

-- CreateIndex
CREATE INDEX "LearningPlanPrice_tenantId_planId_isActive_idx" ON "LearningPlanPrice"("tenantId", "planId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LearningPlanPrice_tenantId_id_key" ON "LearningPlanPrice"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "LearningPlanPrice_tenantId_planId_id_key" ON "LearningPlanPrice"("tenantId", "planId", "id");

-- CreateIndex
CREATE INDEX "SaaSSubscription_tenantId_status_idx" ON "SaaSSubscription"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SaaSSubscription_tenantId_currentPeriodEnd_idx" ON "SaaSSubscription"("tenantId", "currentPeriodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "SaaSSubscription_tenantId_id_key" ON "SaaSSubscription"("tenantId", "id");

-- CreateIndex
CREATE INDEX "LearningSubscription_tenantId_userId_status_idx" ON "LearningSubscription"("tenantId", "userId", "status");

-- CreateIndex
CREATE INDEX "LearningSubscription_tenantId_currentPeriodEnd_idx" ON "LearningSubscription"("tenantId", "currentPeriodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "LearningSubscription_tenantId_id_key" ON "LearningSubscription"("tenantId", "id");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_type_status_idx" ON "Invoice"("tenantId", "type", "status");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_userId_idx" ON "Invoice"("tenantId", "userId");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_issuedAt_idx" ON "Invoice"("tenantId", "issuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_tenantId_id_key" ON "Invoice"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_tenantId_invoiceNumber_key" ON "Invoice"("tenantId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "InvoiceItem_tenantId_invoiceId_idx" ON "InvoiceItem"("tenantId", "invoiceId");

-- CreateIndex
CREATE INDEX "Payment_tenantId_status_createdAt_idx" ON "Payment"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_tenantId_invoiceId_idx" ON "Payment"("tenantId", "invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tenantId_id_key" ON "Payment"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tenantId_idempotencyKey_key" ON "Payment"("tenantId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerCode_providerReference_key" ON "Payment"("providerCode", "providerReference");

-- AddForeignKey
ALTER TABLE "SaaSPlanPrice" ADD CONSTRAINT "SaaSPlanPrice_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SaaSPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningPlan" ADD CONSTRAINT "LearningPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningPlanPrice" ADD CONSTRAINT "LearningPlanPrice_tenantId_planId_fkey" FOREIGN KEY ("tenantId", "planId") REFERENCES "LearningPlan"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaaSSubscription" ADD CONSTRAINT "SaaSSubscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaaSSubscription" ADD CONSTRAINT "SaaSSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SaaSPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaaSSubscription" ADD CONSTRAINT "SaaSSubscription_planId_priceId_fkey" FOREIGN KEY ("planId", "priceId") REFERENCES "SaaSPlanPrice"("planId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningSubscription" ADD CONSTRAINT "LearningSubscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningSubscription" ADD CONSTRAINT "LearningSubscription_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "User"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningSubscription" ADD CONSTRAINT "LearningSubscription_tenantId_planId_fkey" FOREIGN KEY ("tenantId", "planId") REFERENCES "LearningPlan"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningSubscription" ADD CONSTRAINT "LearningSubscription_tenantId_planId_priceId_fkey" FOREIGN KEY ("tenantId", "planId", "priceId") REFERENCES "LearningPlanPrice"("tenantId", "planId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_saasSubscriptionId_fkey" FOREIGN KEY ("tenantId", "saasSubscriptionId") REFERENCES "SaaSSubscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_learningSubscriptionId_fkey" FOREIGN KEY ("tenantId", "learningSubscriptionId") REFERENCES "LearningSubscription"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_tenantId_invoiceId_fkey" FOREIGN KEY ("tenantId", "invoiceId") REFERENCES "Invoice"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_invoiceId_fkey" FOREIGN KEY ("tenantId", "invoiceId") REFERENCES "Invoice"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- CONTRAINTES DE VALIDATION DES DONNÉES DE FACTURATION
-- ============================================================

-- Les prix des offres ne peuvent pas être négatifs.
ALTER TABLE "SaaSPlanPrice"
ADD CONSTRAINT "SaaSPlanPrice_amount_check"
CHECK ("amount" >= 0);

ALTER TABLE "LearningPlanPrice"
ADD CONSTRAINT "LearningPlanPrice_amount_check"
CHECK ("amount" >= 0);

-- La durée d'une période de facturation doit être positive.
ALTER TABLE "SaaSPlanPrice"
ADD CONSTRAINT "SaaSPlanPrice_intervalCount_check"
CHECK ("intervalCount" > 0);

ALTER TABLE "LearningPlanPrice"
ADD CONSTRAINT "LearningPlanPrice_intervalCount_check"
CHECK ("intervalCount" > 0);

-- Les montants enregistrés dans les souscriptions doivent être positifs ou nuls.
ALTER TABLE "SaaSSubscription"
ADD CONSTRAINT "SaaSSubscription_amountSnapshot_check"
CHECK ("amountSnapshot" >= 0);

ALTER TABLE "LearningSubscription"
ADD CONSTRAINT "LearningSubscription_amountSnapshot_check"
CHECK ("amountSnapshot" >= 0);

-- La durée de chaque souscription doit être positive.
ALTER TABLE "SaaSSubscription"
ADD CONSTRAINT "SaaSSubscription_intervalCount_check"
CHECK ("intervalCount" > 0);

ALTER TABLE "LearningSubscription"
ADD CONSTRAINT "LearningSubscription_intervalCount_check"
CHECK ("intervalCount" > 0);

-- La date de fin doit être postérieure à la date de début.
ALTER TABLE "SaaSSubscription"
ADD CONSTRAINT "SaaSSubscription_period_check"
CHECK (
    "currentPeriodStart" IS NULL
    OR "currentPeriodEnd" IS NULL
    OR "currentPeriodEnd" > "currentPeriodStart"
);

ALTER TABLE "LearningSubscription"
ADD CONSTRAINT "LearningSubscription_period_check"
CHECK (
    "currentPeriodStart" IS NULL
    OR "currentPeriodEnd" IS NULL
    OR "currentPeriodEnd" > "currentPeriodStart"
);

-- Une facture doit être associée à un seul domaine d'abonnement.
ALTER TABLE "Invoice"
ADD CONSTRAINT "Invoice_subscription_type_check"
CHECK (
    (
        "type" = 'SAAS'
        AND "saasSubscriptionId" IS NOT NULL
        AND "learningSubscriptionId" IS NULL
    )
    OR
    (
        "type" = 'LEARNING'
        AND "learningSubscriptionId" IS NOT NULL
        AND "saasSubscriptionId" IS NULL
    )
);

-- Les montants d'une facture ne peuvent pas être négatifs.
ALTER TABLE "Invoice"
ADD CONSTRAINT "Invoice_amounts_check"
CHECK (
    "subtotal" >= 0
    AND "taxAmount" >= 0
    AND "totalAmount" >= 0
    AND "totalAmount" = "subtotal" + "taxAmount"
);

-- Validation des lignes de facture.
ALTER TABLE "InvoiceItem"
ADD CONSTRAINT "InvoiceItem_values_check"
CHECK (
    "quantity" > 0
    AND "unitPrice" >= 0
    AND "taxRate" >= 0
    AND "taxRate" <= 100
    AND "taxAmount" >= 0
    AND "lineTotal" >= 0
);

-- Un paiement doit avoir un montant strictement positif.
ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_amount_check"
CHECK ("amount" > 0);

-- Le code fournisseur et sa référence doivent être renseignés ensemble.
ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_provider_reference_check"
CHECK (
    ("providerCode" IS NULL AND "providerReference" IS NULL)
    OR
    ("providerCode" IS NOT NULL AND "providerReference" IS NOT NULL)
);