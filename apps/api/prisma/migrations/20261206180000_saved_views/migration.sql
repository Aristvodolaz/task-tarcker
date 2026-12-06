-- Saved issue views: personal or shared inside one tenant (ADR-0015).
CREATE TYPE "SavedViewVisibility" AS ENUM ('PERSONAL', 'SHARED');

CREATE TABLE "SavedView" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "visibility" "SavedViewVisibility" NOT NULL DEFAULT 'PERSONAL',
    "filterVersion" INTEGER NOT NULL DEFAULT 1,
    "filter" JSONB NOT NULL,
    "sort" TEXT NOT NULL DEFAULT 'number',
    "dir" TEXT NOT NULL DEFAULT 'asc',
    "columns" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedView_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SavedViewFavorite" (
    "tenantId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "viewId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedViewFavorite_pkey" PRIMARY KEY ("tenantId", "userId", "viewId")
);

CREATE INDEX "SavedView_tenantId_ownerId_idx" ON "SavedView"("tenantId", "ownerId");
CREATE INDEX "SavedView_tenantId_visibility_idx" ON "SavedView"("tenantId", "visibility");

ALTER TABLE "SavedView" ADD CONSTRAINT "SavedView_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedView" ADD CONSTRAINT "SavedView_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SavedViewFavorite" ADD CONSTRAINT "SavedViewFavorite_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedViewFavorite" ADD CONSTRAINT "SavedViewFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedViewFavorite" ADD CONSTRAINT "SavedViewFavorite_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "SavedView"("id") ON DELETE CASCADE ON UPDATE CASCADE;
