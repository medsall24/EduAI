import PDFDocument from "pdfkit";
import QRCode from "qrcode";

export interface CertificatePdfData {
  learnerName: string;
  formationTitle: string;
  tenantName: string;
  verificationCode: string;
  verificationUrl: string;
  issuedAt: Date;
}

export class CertificatePdfService {
  /**
   * Génère un certificat PDF professionnel avec QR code de vérification.
   */
  static async generate(data: CertificatePdfData): Promise<Buffer> {
    // Génération du QR code contenant le lien public de vérification.
    const qrCodeDataUrl = await QRCode.toDataURL(data.verificationUrl, {
      errorCorrectionLevel: "H",
      margin: 2,
      width: 220,
    });

    const qrCodeBuffer = Buffer.from(
      qrCodeDataUrl.split(",")[1],
      "base64",
    );

    // Création du document PDF au format paysage.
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
          Title: "Certificat de réussite",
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
      doc
        .font("Helvetica-Bold")
        .fontSize(17)
        .fillColor("#17365D")
        .text(data.tenantName, 65, 65, {
          align: "center",
          width: pageWidth - 130,
        });

      // Titre principal.
      doc
        .font("Helvetica-Bold")
        .fontSize(31)
        .fillColor("#17365D")
        .text("CERTIFICAT DE RÉUSSITE", 65, 115, {
          align: "center",
          width: pageWidth - 130,
        });

      doc
        .font("Helvetica")
        .fontSize(13)
        .fillColor("#555555")
        .text("Le présent certificat est décerné à", 65, 175, {
          align: "center",
          width: pageWidth - 130,
        });

      // Nom de l'apprenant.
      doc
        .font("Helvetica-Bold")
        .fontSize(27)
        .fillColor("#222222")
        .text(data.learnerName, 65, 210, {
          align: "center",
          width: pageWidth - 130,
        });

      doc
        .font("Helvetica")
        .fontSize(13)
        .fillColor("#555555")
        .text("Pour avoir satisfait aux exigences de la formation", 65, 260, {
          align: "center",
          width: pageWidth - 130,
        });

      // Intitulé de la formation.
      doc
        .font("Helvetica-Bold")
        .fontSize(20)
        .fillColor("#17365D")
        .text(data.formationTitle, 65, 290, {
          align: "center",
          width: pageWidth - 130,
        });

      // Date de délivrance.
      doc
        .font("Helvetica")
        .fontSize(11)
        .fillColor("#555555")
        .text(
          `Délivré le ${data.issuedAt.toLocaleDateString("fr-FR")}`,
          65,
          345,
          {
            align: "center",
            width: pageWidth - 130,
          },
        );

      // Code unique du certificat.
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#777777")
        .text(`Référence : ${data.verificationCode}`, 65, 380, {
          align: "center",
          width: pageWidth - 130,
        });

      // QR code permettant de vérifier publiquement le certificat.
      doc.image(qrCodeBuffer, pageWidth - 145, pageHeight - 155, {
        fit: [85, 85],
      });

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#555555")
        .text("Vérifier l'authenticité", pageWidth - 155, pageHeight - 65, {
          width: 105,
          align: "center",
        });

      doc.end();
    });
  }
}