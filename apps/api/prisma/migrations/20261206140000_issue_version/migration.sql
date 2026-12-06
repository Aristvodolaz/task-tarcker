-- Existing issues start at version 1. The default covers rows already in the table.
ALTER TABLE "Issue" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
