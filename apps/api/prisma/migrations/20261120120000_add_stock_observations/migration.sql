CREATE TABLE "StockObservation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "updated" INTEGER NOT NULL,
    "failed" INTEGER NOT NULL,
    "skipped" INTEGER NOT NULL,
    "messages" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "StockObservation_createdAt_idx" ON "StockObservation"("createdAt");
