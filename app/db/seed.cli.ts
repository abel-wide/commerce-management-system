import "dotenv/config";
import { getPool } from "./index.server";
import { seedDatabase } from "./seed.server";

async function main(): Promise<void> {
  try {
    console.log("Seeding MySQL Commerce Management System database...");
    await seedDatabase();
    console.log("Database seed completed successfully.");
  } catch (error) {
    console.error("Failed to seed database:", error);
    process.exitCode = 1;
  } finally {
    await getPool().end();
  }
}

void main();
