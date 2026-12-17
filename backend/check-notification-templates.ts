
import { prisma } from "./src/config/prisma.js";

async function main(): Promise<void> {
  const templates = await prisma.notificationTemplate.findMany({
    select: {
      id: true,
      key: true,
      locale: true,
      channel: true,
      version: true,
      isActive: true,
      tenantId: true,
    },
    orderBy: [
      { key: "asc" },
      { locale: "asc" },
      { channel: "asc" },
    ],
  });

  console.log(
    "=== TEMPLATES DE NOTIFICATION ===",
  );

  console.table(templates);

  console.log(
    `Nombre total de templates : ${templates.length}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(
      "Erreur lors de la lecture des templates :",
      error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
