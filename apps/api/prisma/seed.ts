import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { resolveDatabaseUrl } from "../src/config/database";
import { hashPassword } from "../src/modules/auth/password";

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({
    url: resolveDatabaseUrl(process.env.DATABASE_URL),
  }),
});

async function main() {
  // Re-running the seed preserves an existing account and its password.
  await prisma.user.upsert({
    where: { username: "amir" },
    update: {},
    create: {
      username: "amir",
      passwordHash: await hashPassword("admin123"),
    },
  });
  console.log("Seed complete: amir account is present.");

  await prisma.user.upsert({
    where: { username: "yahya" },
    update: {},
    create: {
      username: "yahya",
      passwordHash: await hashPassword("admin123"),
    },
  });
  console.log("Seed complete: yahya account is present.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
