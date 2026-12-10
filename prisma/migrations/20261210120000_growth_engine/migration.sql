-- CreateEnum
CREATE TYPE "ExperimentStatus" AS ENUM ('RUNNING', 'STOPPED');

-- CreateEnum
CREATE TYPE "ExperimentVerdict" AS ENUM ('WON', 'LOST', 'INCONCLUSIVE');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED', 'CLAIMED', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "Business" (
    "tenant" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model" JSONB NOT NULL,
    "excluded" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Business_pkey" PRIMARY KEY ("tenant")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorRef" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "value" INTEGER,
    "source" TEXT,
    "causedBy" TEXT,
    "props" JSONB NOT NULL DEFAULT '{}',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Experiment" (
    "id" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "playKey" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "hypothesis" TEXT NOT NULL,
    "sources" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ExperimentStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "baseline" JSONB NOT NULL,
    "budgetMinor" INTEGER,
    "verdict" "ExperimentVerdict",
    "notes" TEXT NOT NULL DEFAULT '',
    "stoppedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Experiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Action" (
    "id" TEXT NOT NULL,
    "tenant" TEXT NOT NULL,
    "experimentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "body" JSONB NOT NULL,
    "input" JSONB NOT NULL,
    "problems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ActionStatus" NOT NULL DEFAULT 'DRAFT',
    "result" JSONB,
    "decidedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Action_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Event_tenant_name_at_idx" ON "Event"("tenant", "name", "at");

-- CreateIndex
CREATE INDEX "Event_tenant_source_idx" ON "Event"("tenant", "source");

-- CreateIndex
CREATE UNIQUE INDEX "Event_tenant_eventId_key" ON "Event"("tenant", "eventId");

-- CreateIndex
CREATE INDEX "Experiment_tenant_status_idx" ON "Experiment"("tenant", "status");

-- CreateIndex
CREATE INDEX "Experiment_playKey_verdict_idx" ON "Experiment"("playKey", "verdict");

-- CreateIndex
CREATE INDEX "Action_tenant_status_idx" ON "Action"("tenant", "status");

-- CreateIndex
CREATE INDEX "Action_experimentId_idx" ON "Action"("experimentId");

