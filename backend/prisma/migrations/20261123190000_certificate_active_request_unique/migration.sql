CREATE UNIQUE INDEX "Certificate_one_active_per_enrollment"
ON "Certificate" ("tenantId", "enrollmentId")
WHERE "status" IN (
    'PENDING_VALIDATION',
    'APPROVED',
    'ISSUED'
);