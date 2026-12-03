-- Empêche plusieurs paiements actifs ou réussis pour une même facture.
-- Les paiements échoués, remboursés ou annulés restent conservés dans l'historique.
CREATE UNIQUE INDEX "Payment_one_active_per_invoice_key"
ON "Payment" ("tenantId", "invoiceId")
WHERE "status" IN ('PENDING', 'PROCESSING', 'SUCCEEDED');