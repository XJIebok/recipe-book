import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

// E2E изменяет локальную БД: не допускаем удалённое окружение.
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("Укажите DATABASE_URL в локальном .env.");
let databaseHost: string;
try {
  databaseHost = new URL(databaseUrl).hostname;
} catch {
  throw new Error("Некорректный DATABASE_URL.");
}
if (!["localhost", "127.0.0.1", "[::1]"].includes(databaseHost)) {
  throw new Error("E2E разрешён только для локального PostgreSQL.");
}

const baseURL = "http://127.0.0.1:3107";
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  retries: 0,
  timeout: 90_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    // Не сохраняем trace, в котором могут оказаться данные авторизации.
    trace: "off",
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3107",
    url: `${baseURL}/start`,
    // Не используем случайно запущенный dev-сервер.
    reuseExistingServer: false,
    timeout: 120_000,
    // Сервер и Prisma в тесте работают с одной БД.
    env: { DATABASE_URL: databaseUrl },
  },
});
