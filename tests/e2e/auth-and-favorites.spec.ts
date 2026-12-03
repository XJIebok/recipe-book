import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

const prisma = new PrismaClient();
const name = "Тест ЛР7";
const email = `e2e-${randomUUID()}@example.test`;
const password = `Test-${randomUUID()}!`;
let userId: string | undefined;
let registrationAttempted = false;

// Удаляем исключительно временного пользователя этого запуска.
// FavoriteRecipe удаляется каскадно, seed-рецепты не изменяются.
test.afterAll(async () => {
  try {
    if (registrationAttempted) {
      await prisma.user.deleteMany({ where: { email, name, ...(userId ? { id: userId } : {}) } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

function waitForApi(page: Page, path: string, method: string) {
  return page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === method);
}

async function openRecipe(page: Page, recipe: { id: number; title: string; slug: string }) {
  // Названия рецептов не уникальны: выбираем карточку по ID из PostgreSQL.
  const card = page.locator(`article[data-recipe-id="${recipe.id}"]`);
  const trigger = card.getByRole("button");
  await expect(card).toHaveCount(1);
  await expect(trigger.getByText(recipe.title, { exact: true })).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: recipe.title, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Открыть полный рецепт" })).toHaveAttribute("href", `/recipes/${recipe.slug}`);
  return dialog;
}

async function logout(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Открыть меню" }).click();
  const menu = page.getByRole("dialog", { name: "Навигация" });
  await expect(menu.getByText(name, { exact: true })).toBeVisible();
  const response = waitForApi(page, "/api/auth/logout", "POST");
  await menu.getByRole("button", { name: "Выйти", exact: true }).click();
  expect((await response).status()).toBe(200);
  await expect(menu).toBeHidden();
  const me = await page.request.get("/api/auth/me");
  expect(me.status()).toBe(200);
  expect(await me.json()).toEqual({ user: null });
}

test("Регистрация, избранное, восстановление сессии, вход и выход", async ({ page }) => {
  // Используем устойчивый системный рецепт, не создавая и не удаляя его.
  const recipe = await prisma.recipe.findUnique({ where: { slug: "pancakes" }, select: { id: true, title: true, slug: true } });
  if (!recipe) throw new Error("В БД нет seed-рецепта pancakes.");
  if (await prisma.user.findUnique({ where: { email } })) throw new Error("Тестовый email уже существует.");

  await test.step("Регистрация через форму", async () => {
    await page.goto("/auth/register", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Имя", { exact: true }).fill(name);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Пароль", { exact: true }).fill(password);
    await page.getByLabel("Повторите пароль", { exact: true }).fill(password);
    const response = waitForApi(page, "/api/auth/register", "POST");
    registrationAttempted = true;
    await page.getByRole("button", { name: "Зарегистрироваться" }).click();
    const registered = await response;
    expect(registered.status()).toBe(201);
    const body = await registered.json();
    expect(body.user).toEqual({ id: expect.any(String), name, email });
    userId = body.user.id;
    await expect(page).toHaveURL(/\/gallery$/);
    const session = (await page.context().cookies()).find(cookie => cookie.name === "recipe_session");
    expect(session?.httpOnly).toBe(true);
  });

  await test.step("Добавление рецепта и проверка PostgreSQL", async () => {
    const dialog = await openRecipe(page, recipe);
    const add = dialog.getByRole("button", { name: /Добавить в избранное/ });
    await expect(add).toHaveAttribute("aria-pressed", "false");
    const response = waitForApi(page, `/api/favorites/${recipe.id}`, "POST");
    await add.click();
    expect((await response).status()).toBe(201);
    await expect(dialog.getByRole("button", { name: /Удалить из избранного/ })).toHaveAttribute("aria-pressed", "true");
    expect(await prisma.favoriteRecipe.count({ where: { user: { email }, recipeId: recipe.id } })).toBe(1);
  });

  await test.step("Сохранение состояния после reload", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    const dialog = await openRecipe(page, recipe);
    await expect(dialog.getByRole("button", { name: /Удалить из избранного/ })).toHaveAttribute("aria-pressed", "true");
    const me = await page.request.get("/api/auth/me");
    expect(me.status()).toBe(200);
    expect(await me.json()).toEqual({ user: { id: userId, name, email } });
    await dialog.getByRole("button", { name: "Закрыть окно" }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step("Выход, гостевой интерфейс и повторный вход", async () => {
    await logout(page);
    const guestDialog = await openRecipe(page, recipe);
    await guestDialog.getByRole("link", { name: "Войти, чтобы добавить в избранное" }).click();
    await expect(page).toHaveURL(/\/auth\/login$/);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Пароль", { exact: true }).fill(password);
    const response = waitForApi(page, "/api/auth/login", "POST");
    await page.getByRole("button", { name: "Войти", exact: true }).click();
    expect((await response).status()).toBe(200);
    await expect(page).toHaveURL(/\/gallery$/);
  });

  await test.step("Удаление из избранного и завершение сессии", async () => {
    const dialog = await openRecipe(page, recipe);
    const remove = dialog.getByRole("button", { name: /Удалить из избранного/ });
    await expect(remove).toHaveAttribute("aria-pressed", "true");
    const response = waitForApi(page, `/api/favorites/${recipe.id}`, "DELETE");
    await remove.click();
    expect((await response).status()).toBe(200);
    await expect(dialog.getByRole("button", { name: /Добавить в избранное/ })).toHaveAttribute("aria-pressed", "false");
    expect(await prisma.favoriteRecipe.count({ where: { user: { email }, recipeId: recipe.id } })).toBe(0);
    await dialog.getByRole("button", { name: "Закрыть окно" }).click();
    await logout(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    const guestDialog = await openRecipe(page, recipe);
    await expect(guestDialog.getByRole("link", { name: "Войти, чтобы добавить в избранное" })).toBeVisible();
  });
});
