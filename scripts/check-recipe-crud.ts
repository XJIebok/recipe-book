/** HTTP-проверка этапа 10. Запустить локальный Next.js и затем этот скрипт.
 *  Используются только новые тестовые аккаунты. Не запускать на production-БД.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../app/lib/prisma";
import type { RecipeCardDTO, RecipeDetailsDTO } from "../app/types/recipes";
import sample from "../examples/recipe-crud.example.json";

const base = "http://localhost:3000";
const runId = randomUUID();
const emails = [`crud-a-${runId}@example.test`, `crud-b-${runId}@example.test`];
const userIds: string[] = [];
type Session = { id: string; cookie: string };
type Saved = { id: number; slug: string };

async function call(path: string, expected: number, method = "GET", cookie?: string, body?: unknown, extraHeaders?: Record<string, string>) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const payload = await response.json() as Record<string, unknown>;
  assert.equal(response.status, expected, `${method} ${path}: ожидался ${expected}, получен ${response.status}: ${JSON.stringify(payload)}`);
  if (expected >= 400) assert.ok(Array.isArray(payload.errors), "Ожидался массив errors");
  console.log(`${response.status} ${method} ${path}`);
  return { payload, response };
}

async function register(email: string): Promise<Session> {
  const password = `Test-${randomUUID()}`;
  const { payload, response } = await call("/api/auth/register", 201, "POST", undefined, {
    name: "Тест CRUD", email, password, confirmPassword: password,
  });
  const user = payload.user as { id: string; email: string };
  assert.equal(user.email, email);
  const row = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  assert.equal(row?.id, user.id, "Сервер и скрипт должны использовать одну БД");
  userIds.push(user.id);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie?.startsWith("recipe_session="));
  return { id: user.id, cookie: cookie! };
}

async function list(scope: string, cookie?: string): Promise<RecipeCardDTO[]> {
  return (await call(`/api/recipes?scope=${scope}`, 200, "GET", cookie)).payload.recipes as RecipeCardDTO[];
}

async function details(path: string, cookie?: string): Promise<RecipeDetailsDTO> {
  return (await call(path, 200, "GET", cookie)).payload.recipe as RecipeDetailsDTO;
}

async function main() {
  assert.ok(await prisma.recipe.findUnique({ where: { slug: "pancakes" }, select: { id: true } }), "Сначала заполните начальные данные");
  assert.equal(await prisma.user.count({ where: { email: { in: emails } } }), 0);
  console.log("Тестовые email:", emails.join(", "));
  await call("/api/recipes", 401, "POST", undefined, sample);
  await call("/api/recipes?scope=mine", 401);
  await call("/api/recipes/pancakes", 401, "PUT", undefined, sample);
  await call("/api/recipes/pancakes", 401, "DELETE");
  const a = await register(emails[0]);
  const b = await register(emails[1]);
  const input = { ...sample, title: `Тестовый суп ${runId}` };
  await call("/api/recipes/pancakes", 403, "PUT", a.cookie, input);
  await call("/api/recipes/pancakes", 403, "DELETE", a.cookie);
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, authorId: b.id });
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, slug: "pancakes" });
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, baseServings: 0 });
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, baseServings: 2_147_483_648 });
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, steps: [{ description: "Шаг", ingredients: [{ ingredientKey: "unknown-key" }] }] });
  await call("/api/recipes", 415, "POST", a.cookie, input, { "Content-Type": "text/plain" });
  await call("/api/recipes", 413, "POST", a.cookie, { ...input, summary: "x".repeat(270_000) });
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, image: "https://example.test/photo.png" });
  await call("/api/recipes", 400, "POST", a.cookie, { ...input, videoUrl: "javascript:alert(1)" });
  await call("/api/recipes", 403, "POST", a.cookie, input, { "Sec-Fetch-Site": "cross-site" });
  const prepared = { ...input, formatVersion: 2, steps: [
    {...input.steps[0], outputs:[{key:"broth",name:"Овощной отвар"}]},
    {...input.steps[1], outputUsages:[{outputKey:"broth",quantity:{type:"exact",amount:100,unit:"ml"}}]},
    {description:"Добавить остаток",outputUsages:[{outputKey:"broth",quantity:{type:"remaining"}}]},
  ]};
  await call("/api/recipes", 400, "POST", a.cookie, {...prepared,steps:[prepared.steps[1],prepared.steps[0],prepared.steps[2]]});
  await call("/api/recipes", 400, "POST", a.cookie, {...prepared,formatVersion:1});
  const first = (await call("/api/recipes", 201, "POST", a.cookie, prepared)).payload.recipe as Saved;
  const second = (await call("/api/recipes", 201, "POST", b.cookie, input)).payload.recipe as Saved;
  assert.notEqual(first.slug, second.slug);
  assert.notEqual(first.id, second.id);
  assert.match(first.slug, /^recipe-[a-f0-9-]{36}$/);
  assert.deepEqual((await list("mine", a.cookie)).map(r => r.id), [first.id]);
  assert.deepEqual((await list("mine", b.cookie)).map(r => r.id), [second.id]);
  assert.ok((await list("all")).some(r => r.id === first.id));
  const path = `/api/recipes/${first.slug}`;
  const before = await details(path);
  assert.equal(before.author?.id, a.id);
  assert.equal(before.ingredients.length, 3);
  assert.deepEqual(before.ingredients.map(i => i.quantity.type), ["range", "exact", "qualitative"]);
  assert.equal(before.steps[0].ingredients.find(i => i.recipeIngredientId === before.ingredients[1].id)?.fraction, 0.5);
  const output=before.steps[0].outputs?.[0];assert.ok(output);
  assert.deepEqual(before.steps[1].outputUsages,[{outputId:output.id,quantity:{type:"exact",amount:100,unit:"ml"}}]);
  assert.deepEqual(before.steps[2].outputUsages,[{outputId:output.id,quantity:{type:"remaining"}}]);
  const otherStep=(await details(`/api/recipes/${second.slug}`)).steps[0];
  // БД не принимает связи между разными рецептами и использование на создающем шаге.
  await assert.rejects(prisma.stepOutputUsage.create({data:{recipeId:second.id,stepId:otherStep.id,outputId:output.id,kind:"REMAINING"}}));
  await assert.rejects(prisma.stepOutputUsage.create({data:{recipeId:first.id,stepId:before.steps[0].id,outputId:output.id,kind:"REMAINING"}}));
  await assert.rejects(prisma.recipeStep.update({where:{id:before.steps[0].id},data:{position:4}}));
  await assert.rejects(prisma.stepOutputUsage.update({where:{stepId_outputId:{stepId:before.steps[1].id,outputId:output.id}},data:{amount:0}}));
  await call(path,400,"PUT",a.cookie,{...prepared,steps:[prepared.steps[1],prepared.steps[0],prepared.steps[2]]});
  assert.deepEqual(await details(path),before);
  await call(path, 403, "PUT", b.cookie, input);
  await call(path, 403, "DELETE", b.cookie);
  await call(`/api/favorites/${first.id}`, 201, "POST", b.cookie);
  const updated = { ...input, title: `${input.title} (изменён)`, ingredients: [
    { key: "water-2", ingredientId: "water", quantity: { type: "exact", amount: 700, unit: "ml" } },
  ], steps: [{ description: "Налить воду.", ingredients: [{ ingredientKey: "water-2" }] }] };
  // UPDATE начнётся внутри транзакции, затем неизвестный ингредиент должен вызвать откат.
  const invalid = { ...updated, ingredients: [{ ...updated.ingredients[0], ingredientId: `missing-${runId}`, ingredientName: "Не создавать" }] };
  await call(path, 400, "PUT", a.cookie, invalid);
  assert.equal(await prisma.ingredient.count({ where: { id: `missing-${runId}` } }), 0);
  assert.deepEqual(await details(path), before, "Неудачное редактирование не должно менять рецепт");
  const saved = (await call(path, 200, "PUT", a.cookie, updated)).payload.recipe as Saved;
  assert.deepEqual(saved, first);
  const after = await details(path, b.cookie);
  assert.equal(after.title, updated.title);
  assert.equal(after.author?.id, a.id);
  assert.equal(after.isFavorite, true);
  assert.equal(after.ingredients.length, 1);
  assert.equal(after.steps.length, 1);
  assert.equal(await prisma.stepOutput.count({where:{recipeId:first.id}}),0);
  assert.equal(await prisma.stepOutputUsage.count({where:{recipeId:first.id}}),0);
  assert.equal(after.steps[0].ingredients[0].recipeIngredientId, after.ingredients[0].id);
  assert.equal((await details(`/api/recipes/${second.slug}`)).ingredients.length, 3);
  assert.ok((await list("favorites", b.cookie)).some(r => r.id === first.id));
  await call(path, 200, "DELETE", a.cookie);
  await call(path, 404);
  await call(path, 404, "DELETE", a.cookie);
  await call(path, 404, "PUT", a.cookie, updated);
  assert.equal(await prisma.favoriteRecipe.count({ where: { recipeId: first.id } }), 0);
  assert.equal(await prisma.recipeIngredient.count({ where: { recipeId: first.id } }), 0);
  assert.equal(await prisma.recipeStep.count({ where: { recipeId: first.id } }), 0);
  assert.equal(await prisma.stepIngredientUsage.count({ where: { recipeId: first.id } }), 0);
  assert.equal(await prisma.stepOutput.count({where:{recipeId:first.id}}),0);
  assert.equal(await prisma.stepOutputUsage.count({where:{recipeId:first.id}}),0);
  assert.ok(await prisma.recipe.findUnique({ where: { id: second.id } }));
  await call(`/api/recipes/${second.slug}`, 200, "DELETE", b.cookie);
  console.log("Все сценарии CRUD пройдены.");
}

async function cleanup() {
  // Удаляем только проверенные ID временных аккаунтов этого запуска.
  // Общие количества не удаляем: они могут использоваться другими рецептами.
  if (!userIds.length) return;
  await prisma.$transaction(async tx => {
    await tx.recipe.deleteMany({ where: { authorId: { in: userIds } } });
    await tx.user.deleteMany({ where: { id: { in: userIds }, email: { in: emails } } });
  });
  console.log("Временные рецепты и аккаунты удалены.");
}

main().catch((cause: unknown) => {
  console.error(cause);
  process.exitCode = 1;
}).finally(async () => {
  try { await cleanup(); }
  catch (cause) { console.error("Ошибка очистки; проверьте тестовые email:", emails, cause); process.exitCode = 1; }
  finally { await prisma.$disconnect(); }
});
