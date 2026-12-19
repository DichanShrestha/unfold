import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/**
 * Lazily created so importing this module never requires environment
 * variables. This keeps `next build` independent of a live database.
 */
export function getDb(): PrismaClient {
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set.");
  }

  const adapter = new PrismaPg({ connectionString });
  const client = new PrismaClient({ adapter });

  // Reuse one pooled client per server instance in every environment. In
  // production each delivery request asks for several models; creating a new
  // client per call leaks connection pools until the database refuses new
  // sessions. Keeping it on globalThis also survives dev hot reloads.
  globalForPrisma.prisma = client;

  return client;
}
