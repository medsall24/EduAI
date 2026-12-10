-- CreateEnum
CREATE TYPE "AppLocale" AS ENUM ('fr', 'en', 'ar');

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "defaultLocale" "AppLocale" NOT NULL DEFAULT 'fr';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "preferredLocale" "AppLocale";
