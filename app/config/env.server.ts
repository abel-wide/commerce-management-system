import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  APP_URL: z.string().url().default("http://localhost:5173"),
  SESSION_SECRET: z
    .string()
    .min(16, "SESSION_SECRET must be at least 16 characters")
    .default("dev-commerce-session-secret-change-in-production-982341"),
  DB_HOST: z.string().min(1).default("localhost"),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1).default("root"),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().min(1).default("commerce_db"),
  DB_SSL: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  COMMERCE_NAME: z.string().default("Apex Commerce Enterprises"),
  COMMERCE_DESCRIPTION: z
    .string()
    .default(
      "A modern retail and wholesale commerce management operation specializing in electronics, office supplies, and consumer essentials."
    ),
  COMMERCE_EMAIL: z.string().email().default("contact@apexcommerce.local"),
  COMMERCE_PHONE: z.string().default("+251-11-555-0190"),
  COMMERCE_ADDRESS: z
    .string()
    .default("Bole Sub-City, Addis Ababa, Ethiopia"),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

/**
 * Validates and returns the server environment configuration.
 * Throws an explicit error if required variables fail Zod validation.
 */
export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
