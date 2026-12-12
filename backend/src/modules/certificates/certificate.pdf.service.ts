import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { existsSync } from "node:fs";
import path from "node:path";

import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

export interface CertificatePdfData {
  learnerName: string;
  formationTitle: string;
  tenantName: string;
  verificationCode: string;
  verificationUrl: string;
  issuedAt: Date;
  /** Langue du certificat. Le français est utilisé par défaut. */
  locale?: SupportedLocale;
}

type CertificateLabels = {
  title: string;
  awardedTo: string;
  completion: string;
  issuedOn: string;
  reference: string;
  verify: string;
};

const CERTIFICATE_LABELS: Record<SupportedLocale, CertificateLabels> = {
  fr: {
    title: "CERTIFICAT DE RÉUSSITE",
    awardedTo: "Le présent certificat est décerné à",
    completion: "Pour avoir satisfait aux exigences de la formation",
    issuedOn: "Délivré le",
    reference: "Référence :",
    verify: "Vérifier l'authenticité",
  },
  en: {
    title: "CERTIFICATE OF ACHIEVEMENT",
    awardedTo: "This certificate is proudly awarded to",
    completion: "For successfully completing the requirements of the course",
    issuedOn: "Issued on",
    reference: "Reference:",
    verify: "Verify authenticity",
  },
  ar: {
    title: "شهادة إتمام",
    awardedTo: "تُمنح هذه الشهادة إلى",
    completion: "لإتمام متطلبات الدورة التدريبية بنجاح",
    issuedOn: "تاريخ الإصدار:",
    reference: "الرقم المرجعي:",
    verify: "التحقق من صحة الشهادة",
  },
};

/**
 * Police Unicode utilisée pour le texte arabe.
 * CERTIFICATE_FONT_AR doit pointer vers une police TTF/OTF compatible.
 */
function getArabicFontPath(): string {
  const configuredPath = process.env.CERTIFICATE_FONT_AR?.trim();

  if (!configuredPath) {
    throw new Error(
      "La police arabe du certificat n'est pas configurée. Définissez CERTIFICATE_FONT_AR vers un fichier TTF/OTF compatible avec l'arabe.",
    );
  }

  const resolvedPath = path.resolve(configuredPath);

  if (!existsSync(resolvedPath)) {
    throw new Error(
      `La police arabe configurée est introuvable : ${resolvedPath}`,
    );
  }

  return resolvedPath;
}

export class CertificatePdfService {
  /**
   * Génère un certificat PDF professionnel multilingue avec QR code.
   *
   * Pour l'arabe, le texte est transmis directement à PDFKit/Fontkit :
   * les tests réalisés avec PDFKit 0.21.0 et Noto Naskh Arabic ont montré
   * que le texte arabe natif est correctement façonné. Les libellés et
   * leurs valeurs (date, référence, etc.) sont dessinés séparément afin
   * d'éviter les problèmes de BiDi dans une même chaîne mixte.
   *
   * Le français reste la langue par défaut pour préserver les anciens appels.
   */
  static async generate(data: CertificatePdfData): Promise<Buffer> {
    const locale = data.locale ?? DEFAULT_LOCALE;
    const labels = CERTIFICATE_LABELS[locale];
    const isArabic = locale === "ar";
    const textFont = isArabic ? getArabicFontPath() : "Helvetica";
    const boldFont = isArabic ? textFont : "Helvetica-Bold";
    const textAlign = isArabic ? "right" : "center";

    const dateLocale =
      locale === "ar" ? "ar-MA" : locale === "en" ? "en-US" : "fr-FR";
    const formattedDate = new Intl.DateTimeFormat(dateLocale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(data.issuedAt);

    const qrCodeDataUrl = await QRCode.toDataURL(data.verificationUrl, {
      errorCorrectionLevel: "H",
      margin: 2,
      width: 220,
    });
    const qrCodeBuffer = Buffer.from(qrCodeDataUrl.split(",")[1], "base64");

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: "A4",
        layout: "landscape",
        margins: {
          top: 45,
          bottom: 45,
          left: 55,
          right: 55,
        },
        info: {
          Title: labels.title,
          Author: data.tenantName,
          Subject: data.formationTitle,
        },
      });

      const chunks: Buffer[] = [];

      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const pageWidth = doc.page.width;
      const pageHeight = doc.page.height;
      const contentX = 65;
      const contentWidth = pageWidth - 130;

      if (isArabic) {
        doc.registerFont("CertificateArabic", textFont);
      }

      const drawText = (
        value: string,
        y: number,
        options: {
          font?: string;
          size: number;
          color: string;
          align?: "left" | "center" | "right";
          x?: number;
          width?: number;
        },
      ): void => {
        doc
          .font(options.font ?? textFont)
          .fontSize(options.size)
          .fillColor(options.color)
          .text(value, options.x ?? contentX, y, {
            align: options.align ?? textAlign,
            width: options.width ?? contentWidth,
          });
      };

      // Cadre décoratif du certificat.
      doc
        .lineWidth(3)
        .strokeColor("#17365D")
        .rect(25, 25, pageWidth - 50, pageHeight - 50)
        .stroke();

      doc
        .lineWidth(1)
        .strokeColor("#C5A34A")
        .rect(34, 34, pageWidth - 68, pageHeight - 68)
        .stroke();

      // En-tête de l'établissement.
      drawText(data.tenantName, 65, {
        font: boldFont,
        size: 17,
        color: "#17365D",
      });

      // Titre principal.
      drawText(labels.title, 115, {
        font: boldFont,
        size: isArabic ? 29 : 31,
        color: "#17365D",
      });

      drawText(labels.awardedTo, 175, {
        size: 13,
        color: "#555555",
      });

      // Nom de l'apprenant : valeur seule, sans libellé mixte.
      drawText(data.learnerName, 210, {
        font: boldFont,
        size: 27,
        color: "#222222",
      });

      drawText(labels.completion, 260, {
        size: 13,
        color: "#555555",
      });

      // Intitulé de la formation.
      drawText(data.formationTitle, 290, {
        font: boldFont,
        size: 20,
        color: "#17365D",
      });

      // Date : libellé et valeur séparés pour éviter le mélange RTL/LTR.
      if (isArabic) {
        drawText(labels.issuedOn, 345, {
          size: 11,
          color: "#555555",
        });
        drawText(formattedDate, 363, {
          size: 11,
          color: "#555555",
        });
      } else {
        drawText(`${labels.issuedOn} ${formattedDate}`, 345, {
          size: 11,
          color: "#555555",
        });
      }

      // Référence : code conservé dans son ordre gauche-à-droite.
      if (isArabic) {
        drawText(labels.reference, 390, {
          size: 9,
          color: "#777777",
        });
        drawText(data.verificationCode, 405, {
          font: "Helvetica",
          size: 8,
          color: "#777777",
        });
      } else {
        drawText(`${labels.reference} ${data.verificationCode}`, 390, {
          font: "Helvetica",
          size: 8,
          color: "#777777",
        });
      }

      // QR code de vérification publique.
      doc.image(qrCodeBuffer, pageWidth - 145, pageHeight - 155, {
        fit: [85, 85],
      });

      drawText(labels.verify, pageHeight - 65, {
        size: 8,
        color: "#555555",
        align: isArabic ? "right" : "center",
        x: pageWidth - 155,
        width: 105,
      });

      doc.end();
    });
  }
}
