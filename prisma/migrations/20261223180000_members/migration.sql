-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "disconnectedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Member" (
    "tenant" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("tenant","sub")
);

-- CreateIndex
CREATE INDEX "Member_sub_idx" ON "Member"("sub");

-- AddForeignKey
ALTER TABLE "Member" ADD CONSTRAINT "Member_tenant_fkey" FOREIGN KEY ("tenant") REFERENCES "Business"("tenant") ON DELETE CASCADE ON UPDATE CASCADE;

