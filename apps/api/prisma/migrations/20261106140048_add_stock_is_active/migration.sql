-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Stock" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "minBubbleRange" DECIMAL NOT NULL,
    "maxBubbleRange" DECIMAL NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastPrice" DECIMAL,
    "lastBubble" DECIMAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Stock" ("code", "createdAt", "id", "lastBubble", "lastPrice", "maxBubbleRange", "minBubbleRange", "name", "updatedAt") SELECT "code", "createdAt", "id", "lastBubble", "lastPrice", "maxBubbleRange", "minBubbleRange", "name", "updatedAt" FROM "Stock";
DROP TABLE "Stock";
ALTER TABLE "new_Stock" RENAME TO "Stock";
CREATE UNIQUE INDEX "Stock_code_key" ON "Stock"("code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
