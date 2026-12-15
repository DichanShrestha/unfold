import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma CLI commands (migrate, studio, db execute) use a direct or session
// connection. Application traffic uses DATABASE_URL through the pg adapter,
// which can point at a transaction pooler.
const cliUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: cliUrl,
  },
});
