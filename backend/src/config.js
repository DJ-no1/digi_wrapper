import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
    PORT: z.coerce.number().default(4000),
    MONGODB_URI: z.string().default("mongodb://127.0.0.1:27017"),
    MONGODB_DB: z.string().default("digi_wrapper"),
    DO_API_TOKEN: z.string().optional(),
    DO_REGION: z.string().default("nyc1"),
    DO_SIZE: z.string().default("s-1vcpu-1gb"),
    DO_IMAGE: z.string().default("ubuntu-24-04-x64"),
    DO_SSH_KEYS: z
        .string()
        .optional()
        .transform((value) =>
            value
                ? value
                      .split(",")
                      .map((item) => item.trim())
                      .filter(Boolean)
                : []
        ),
    DO_SSH_USER: z.string().default("root"),
    DO_SSH_PORT: z.coerce.number().int().positive().default(22),
    DO_SSH_PRIVATE_KEY: z.string().optional(),
    DO_SSH_PRIVATE_KEY_PATH: z.string().optional(),
    DO_SSH_KEY_PASSPHRASE: z.string().optional(),
    VPS_TTL_MINUTES: z.coerce.number().default(60),
    DO_MOCK: z
        .string()
        .optional()
        .transform((v) => v === "1" || v === "true"),
    FRONTEND_ORIGIN: z.string().default("http://localhost:3000"),
    JWT_ACCESS_SECRET: z.string().default("dev-access-secret-change-me"),
    JWT_REFRESH_SECRET: z.string().default("dev-refresh-secret-change-me"),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
    AUTH_ALLOW_LEGACY_HEADER: z
        .string()
        .optional()
        .transform((v) => v === "1" || v === "true")
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error("Invalid environment configuration", parsed.error.flatten());
    process.exit(1);
}

const env = parsed.data;
if (!env.DO_MOCK && !env.DO_API_TOKEN) {
    console.error("DO_API_TOKEN is required unless DO_MOCK=true");
    process.exit(1);
}

export default env;
