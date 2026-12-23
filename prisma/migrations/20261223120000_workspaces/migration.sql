-- Workspaces (docs/PLAN.md §7 U1): a business's profile, its autonomy, and the market it sits under.
-- Additive: existing rows keep working; autonomy starts empty (every action kind = suggest).

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "autonomy" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "parent" TEXT,
ADD COLUMN     "profile" JSONB;

-- CreateIndex
CREATE INDEX "Business_parent_idx" ON "Business"("parent");

-- AddForeignKey
ALTER TABLE "Business" ADD CONSTRAINT "Business_parent_fkey" FOREIGN KEY ("parent") REFERENCES "Business"("tenant") ON DELETE SET NULL ON UPDATE CASCADE;

-- U0 kept the profile inside the model; move any saved one to its own column.
UPDATE "Business" SET "profile" = "model"->'profile', "model" = "model" - 'profile' WHERE "model" ? 'profile';
