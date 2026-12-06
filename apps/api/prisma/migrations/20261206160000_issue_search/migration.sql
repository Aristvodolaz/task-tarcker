-- Russian full-text index for issue title and description (ADR-0014).
CREATE INDEX "Issue_search_fts" ON "Issue" USING GIN (
  to_tsvector('russian', "title" || ' ' || "description")
);
