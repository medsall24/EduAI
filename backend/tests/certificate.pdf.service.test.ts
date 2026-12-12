import { describe, expect, it } from "vitest";
import { CertificatePdfService } from "../src/modules/certificates/certificate.pdf.service.js";

const baseCertificate = {
  learnerName: "Mohamed Sall",
  formationTitle: "Développement informatique",
  tenantName: "EDUAI",
  verificationCode: "TEST-CERTIFICATE-2026",
  verificationUrl:
    "http://localhost:3000/api/certificates/public/verify/TEST-CERTIFICATE-2026",
  issuedAt: new Date("2026-11-21T10:00:00.000Z"),
};

function expectValidPdf(pdfBuffer: Buffer): void {
  expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
  expect(pdfBuffer.length).toBeGreaterThan(1000);
  expect(pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

  // Le QR code est intégré au PDF sous forme d'image.
  expect(pdfBuffer.toString("latin1")).toContain("/Subtype /Image");
}

describe("CertificatePdfService", () => {
  it("should generate a French certificate with an embedded QR code", async () => {
    const pdfBuffer = await CertificatePdfService.generate({
      ...baseCertificate,
      locale: "fr",
    });

    expectValidPdf(pdfBuffer);
  });

  it("should generate an English certificate with an embedded QR code", async () => {
    const pdfBuffer = await CertificatePdfService.generate({
      ...baseCertificate,
      learnerName: "Mohamed Sall",
      formationTitle: "Software Development",
      locale: "en",
    });

    expectValidPdf(pdfBuffer);
  });

  it("should generate an Arabic certificate with an embedded QR code", async () => {
    const pdfBuffer = await CertificatePdfService.generate({
      ...baseCertificate,
      learnerName: "محمد سال",
      formationTitle: "تطوير البرمجيات",
      locale: "ar",
    });

    expectValidPdf(pdfBuffer);
  });

  it("should use French by default when no locale is provided", async () => {
    const pdfBuffer = await CertificatePdfService.generate(baseCertificate);

    expectValidPdf(pdfBuffer);
  });
});
