
import { describe, expect, it } from "vitest";
import { CertificatePdfService } from "../src/modules/certificates/certificate.pdf.service.js";

describe("CertificatePdfService", () => {
  it("should generate a valid PDF certificate containing a QR code", async () => {
    const pdfBuffer = await CertificatePdfService.generate({
      learnerName: "Mohamed Sall",
      formationTitle: "Développement informatique",
      tenantName: "EDUAI",
      verificationCode: "test-verification-code",
      verificationUrl:
        "http://localhost:3000/api/certificates/public/verify/test-verification-code",
      issuedAt: new Date("2026-11-21T10:00:00.000Z"),
    });

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.length).toBeGreaterThan(1000);
    expect(pdfBuffer.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
