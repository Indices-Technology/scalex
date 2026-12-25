-- CreateTable
CREATE TABLE "Channel" (
    "id" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "brokenAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Channel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Link" (
    "code" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "actionId" TEXT,
    "channel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Link_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE UNIQUE INDEX "Channel_tenant_platform_accountId_key" ON "Channel"("tenant", "platform", "accountId");

-- CreateIndex
CREATE INDEX "Link_tenant_idx" ON "Link"("tenant");

-- CreateIndex
CREATE INDEX "Link_actionId_idx" ON "Link"("actionId");

-- AddForeignKey
ALTER TABLE "Channel" ADD CONSTRAINT "Channel_tenant_fkey" FOREIGN KEY ("tenant") REFERENCES "Business"("tenant") ON DELETE CASCADE ON UPDATE CASCADE;
