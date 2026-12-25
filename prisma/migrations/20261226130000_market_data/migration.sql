-- CreateEnum
CREATE TYPE "PlaceKind" AS ENUM ('WORLD', 'COUNTRY', 'STATE', 'LGA', 'MARKET');

-- CreateEnum
CREATE TYPE "ObservationStatus" AS ENUM ('PUBLISHED', 'HELD', 'REJECTED');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('RUNNING', 'OK', 'FAILED');

-- CreateEnum
CREATE TYPE "MeaningBy" AS ENUM ('RULE', 'PERSON', 'AI');

-- CreateEnum
CREATE TYPE "PulseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "DataSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "licence" TEXT NOT NULL,
    "credit" TEXT NOT NULL,
    "tenant" TEXT,
    "autoPublish" BOOLEAN NOT NULL DEFAULT true,
    "lateAfterDays" INTEGER NOT NULL,
    "lockedAt" TIMESTAMP(3),

    CONSTRAINT "DataSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Place" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PlaceKind" NOT NULL,
    "parentId" TEXT,

    CONSTRAINT "Place_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Series" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,

    CONSTRAINT "Series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Observation" (
    "id" SERIAL NOT NULL,
    "seriesId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "at" DATE NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "status" "ObservationStatus" NOT NULL DEFAULT 'PUBLISHED',
    "heldReason" TEXT,
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionRun" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "received" INTEGER NOT NULL DEFAULT 0,
    "added" INTEGER NOT NULL DEFAULT 0,
    "revised" INTEGER NOT NULL DEFAULT 0,
    "held" INTEGER NOT NULL DEFAULT 0,
    "problems" JSONB NOT NULL DEFAULT '[]',
    "error" TEXT,
    "raw" TEXT,

    CONSTRAINT "CollectionRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Headline" (
    "link" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "published" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Headline_pkey" PRIMARY KEY ("link")
);

-- CreateTable
CREATE TABLE "PulseItem" (
    "id" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "seriesId" TEXT,
    "kind" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "meaning" TEXT NOT NULL,
    "meaningBy" "MeaningBy" NOT NULL DEFAULT 'RULE',
    "method" TEXT NOT NULL,
    "direction" TEXT,
    "changePct" DOUBLE PRECISION,
    "value" DOUBLE PRECISION,
    "unit" TEXT,
    "points" JSONB NOT NULL,
    "affects" TEXT[],
    "coverage" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "status" "PulseStatus" NOT NULL DEFAULT 'PUBLISHED',
    "current" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PulseItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Place_parentId_idx" ON "Place"("parentId");

-- CreateIndex
CREATE INDEX "Series_category_idx" ON "Series"("category");

-- CreateIndex
CREATE INDEX "Observation_sourceId_at_idx" ON "Observation"("sourceId", "at");

-- CreateIndex
CREATE INDEX "Observation_at_idx" ON "Observation"("at");

-- CreateIndex
CREATE INDEX "Observation_runId_status_idx" ON "Observation"("runId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Observation_seriesId_placeId_sourceId_unit_at_revision_key" ON "Observation"("seriesId", "placeId", "sourceId", "unit", "at", "revision");

-- CreateIndex
CREATE INDEX "CollectionRun_sourceId_startedAt_idx" ON "CollectionRun"("sourceId", "startedAt");

-- CreateIndex
CREATE INDEX "Headline_country_published_idx" ON "Headline"("country", "published");

-- CreateIndex
CREATE INDEX "PulseItem_country_current_expiresAt_idx" ON "PulseItem"("country", "current", "expiresAt");

-- CreateIndex
CREATE INDEX "PulseItem_seriesId_placeId_at_idx" ON "PulseItem"("seriesId", "placeId", "at");

-- AddForeignKey
ALTER TABLE "Place" ADD CONSTRAINT "Place_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_runId_fkey" FOREIGN KEY ("runId") REFERENCES "CollectionRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionRun" ADD CONSTRAINT "CollectionRun_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "DataSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

