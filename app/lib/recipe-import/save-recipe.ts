import { recipePhotoAlt } from "../recipe-editor/photo-alt";
import { uploadedImageFilename } from "../recipe-images/paths";
import { uploadedImageExists } from "../recipe-images/storage";
import { randomUUID } from "node:crypto";
import { Prisma, type Cuisine } from "@prisma/client";
import { prisma } from "../prisma";
import {
  parseRecipeImport,
  validatePublicMedia,
  type RecipeImportIngredient,
  type RecipeImportInput,
} from "./validation";

// Используется только сервером и локальными scripts, НЕ клиентским React-кодом.
// Публичный API передаёт только подтверждённый серверной сессией authorId.
export type SaveRecipeOptions =
  | { mode?: "create"; authorId?: string; allowCreateIngredients?: boolean }
  | { mode: "update-owned"; slug: string; authorId: string; allowCreateIngredients?: false }
  | { mode: "replace-seeded"; seedSlug: string; allowCreateIngredients?: boolean };

export class RecipeWriteError extends Error {
  constructor(public readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415, message: string) {
    super(message);
    this.name = "RecipeWriteError";
  }
}

export function isRecipeSlug(slug: string): boolean {
  return slug.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

// Вызывается только после условной записи/удаления, не вместо неё.
async function missingOrForbidden(tx: Prisma.TransactionClient, slug: string): Promise<never> {
  const recipe = await tx.recipe.findUnique({ where: { slug }, select: { id: true } });
  if (!recipe) throw new RecipeWriteError(404, "Рецепт не найден.");
  throw new RecipeWriteError(403, "Изменять или удалять можно только свои рецепты.");
}

function normalizedQuantity(ingredient: RecipeImportIngredient): {
  unitCode: string;
  amount: string | null;
  maxAmount: string | null;
} {
  const quantity = ingredient.quantity;
  if (quantity.type === "qualitative") {
    return { unitCode: quantity.value, amount: null, maxAmount: null };
  }
  if (quantity.type === "range") {
    return {
      unitCode: quantity.unit,
      amount: quantity.min.toFixed(3),
      maxAmount: quantity.max.toFixed(3),
    };
  }
  return {
    unitCode: quantity.unit,
    amount: quantity.amount.toFixed(3),
    maxAmount: null,
  };
}

/**
 * Используем уникальный индекс с NULLS NOT DISTINCT из нашей SQL-миграции.
 * Prisma Schema не умеет описывать его как обычный @@unique.
 *
 * INSERT ... ON CONFLICT DO NOTHING безопасен при параллельном импорте и не
 * обновляет общую/неизменяемую IngredientMeasurement. SQL параметризован.
 */
async function getOrCreateMeasurement(
  tx: Prisma.TransactionClient,
  ingredientId: string,
  unitCode: string,
  amount: string | null,
  maxAmount: string | null,
): Promise<number> {
  const inserted = await tx.$queryRaw<Array<{ id: number }>>`
    INSERT INTO "IngredientMeasurement"
      ("ingredientId", "unitCode", "amount", "maxAmount")
    VALUES (
      ${ingredientId}, ${unitCode},
      ${amount}::numeric, ${maxAmount}::numeric
    )
    ON CONFLICT ("ingredientId", "unitCode", "amount", "maxAmount")
    DO NOTHING
    RETURNING "id"
  `;

  if (inserted.length > 0) return inserted[0].id;

  // После завершённого конфликта в READ COMMITTED запись доступна на новом запросе.
  const found = await tx.ingredientMeasurement.findFirst({
    where: { ingredientId, unitCode, amount, maxAmount },
    select: { id: true },
  });
  if (!found) {
    throw new Error(`Не удалось получить общую запись количества ${ingredientId}/${unitCode}`);
  }
  return found.id;
}

/**
 * Атомарное создание рецепта из проверенного JSON-представления.
 * Режим replace-seeded разрешён ТОЛЬКО для собственных рецептов seed:
 * сохраняет ID Recipe и избранное, но полностью пересоздаёт шаги/состав.
 * Для пользовательской публикации используем create с authorId из сессии.
 * update-owned проверяет владельца непосредственно в условии UPDATE.
 */
export async function saveRecipe(
  rawInput: unknown,
  options: SaveRecipeOptions = {},
): Promise<{ id: number; slug: string }> {
  const input: RecipeImportInput = parseRecipeImport(rawInput);
  const isSeed = options.mode === "replace-seeded";
  const isUpdate = options.mode === "update-owned";
  const authorId = options.mode === "replace-seeded" ? null : options.authorId ?? null;
  // Создание ингредиентов разрешено лишь доверенному локальному импорту.
  const canCreateIngredients = !authorId && !isUpdate && options.allowCreateIngredients;
  if (authorId) {
    validatePublicMedia(input);
    const images = new Set([input.image, ...input.steps.map((step) => step.image)]);
    for (const image of images) {
      if (image && uploadedImageFilename(image) && !(await uploadedImageExists(image))) {
        throw new RecipeWriteError(400, "Загруженная фотография не найдена. Загрузите её заново.");
      }
    }
  }

  async function persist(slug: string) {
    if (!isRecipeSlug(slug)) throw new RecipeWriteError(400, "Некорректный идентификатор рецепта.");
    return prisma.$transaction(async (tx) => {
      const recipeData = {
        title: input.title,
        summary: input.summary,
        cuisine: (input.cuisine ?? null) as Cuisine | null,
        baseServings: input.baseServings,
        cookingTimeMinutes: input.cookingTimeMinutes,
        image: input.image ?? null,
        imageAlt: authorId ? (input.image ? recipePhotoAlt(input.title) : null) : input.imageAlt ?? null,
        videoUrl: input.videoUrl ?? null,
      };

      // UPDATE блокирует строку до конца транзакции и атомарно проверяет автора.
      // Параллельное редактирование/удаление того же рецепта не разорвёт состав.
      let recipe: { id: number; slug: string };
      if (options.mode === "update-owned") {
        const result = await tx.recipe.updateMany({
          where: { slug, authorId: options.authorId },
          data: recipeData,
        });
        if (result.count === 0) await missingOrForbidden(tx, slug);
        recipe = await tx.recipe.findUniqueOrThrow({ where: { slug }, select: { id: true, slug: true } });
      } else if (isSeed) {
        // Seed не имеет права заменять пользовательскую запись.
        recipe = await tx.recipe.upsert({
          where: { slug, authorId: null },
          create: { slug, ...recipeData },
          update: recipeData,
          select: { id: true, slug: true },
        });
      } else {
        recipe = await tx.recipe.create({
          data: { slug, ...recipeData, authorId },
          select: { id: true, slug: true },
        });
      }

      const requiredUnits = new Set(input.ingredients.map((item) => normalizedQuantity(item).unitCode));
      for (const step of input.steps) for (const usage of step.outputUsages ?? []) {
        const q = usage.quantity;
        if (q.type === "exact" || q.type === "range") requiredUnits.add(q.unit);
        else if (q.type === "qualitative") requiredUnits.add(q.value);
      }
      for (const code of requiredUnits) {
        const existingUnit = await tx.measurementUnit.findUnique({ where: { code } });
        if (!existingUnit) {
          throw new RecipeWriteError(400, `Единица ${code} отсутствует в справочнике. Выберите другую.`);
        }
      }

      for (const item of input.ingredients) {
        const found = await tx.ingredient.findUnique({ where: { id: item.ingredientId } });
        if (!found) {
          if (!canCreateIngredients || !item.ingredientName) {
            throw new RecipeWriteError(400, `Ингредиент ${item.ingredientId} отсутствует в справочнике.`);
          }
          // Не обновляем уже существующее название данными из внешнего JSON.
          await tx.ingredient.upsert({
            where: { id: item.ingredientId },
            update: {},
            create: { id: item.ingredientId, name: item.ingredientName },
          });
        }
      }

      if (isSeed || isUpdate) {
        // Записи FavoriteRecipe не трогаем, а Recipe.id сохраняется.
        // При удалении шагов связанные StepIngredientUsage удаляются CASCADE.
        await tx.recipeStep.deleteMany({ where: { recipeId: recipe.id } });
        await tx.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
      }

      const ingredientIds = new Map<string, number>();
      for (const item of input.ingredients) {
        const normalized = normalizedQuantity(item);
        const measurementId = await getOrCreateMeasurement(
          tx, item.ingredientId, normalized.unitCode,
          normalized.amount, normalized.maxAmount,
        );
        const association = await tx.recipeIngredient.create({
          data: { recipeId: recipe.id, measurementId },
          select: { id: true },
        });
        ingredientIds.set(item.key, association.id);
      }

      const outputIds = new Map<string, number>();
      for (const [index, step] of input.steps.entries()) {
        const createdStep = await tx.recipeStep.create({
          data: {
            recipeId: recipe.id,
            position: index + 1,
            description: step.description,
            image: step.image ?? null,
            imageAlt: authorId ? (step.image ? recipePhotoAlt(input.title, index + 1) : null) : step.imageAlt ?? null,
            durationMinutes: step.durationMinutes ?? null,
          },
          select: { id: true },
        });

        for (const usage of step.outputUsages ?? []) {
          const outputId = outputIds.get(usage.outputKey);
          if (outputId === undefined) throw new RecipeWriteError(400, "Заготовка не найдена на предыдущих шагах.");
          const q = usage.quantity;
          const kind = q.type === "fraction" ? "FRACTION" : q.type === "exact" ? "EXACT" : q.type === "range" ? "RANGE" : q.type === "qualitative" ? "QUALITATIVE" : q.type === "remaining" ? "REMAINING" : "UNSPECIFIED";
          await tx.stepOutputUsage.create({data:{recipeId:recipe.id,stepId:createdStep.id,outputId,kind,
            fraction:q.type==="fraction"?q.fraction.toFixed(6):null,
            amount:q.type==="exact"?q.amount.toFixed(3):q.type==="range"?q.min.toFixed(3):null,
            maxAmount:q.type==="range"?q.max.toFixed(3):null,
            unitCode:q.type==="exact"||q.type==="range"?q.unit:q.type==="qualitative"?q.value:null,
          }});
        }
        for (const output of step.outputs ?? []) {
          const saved=await tx.stepOutput.create({data:{recipeId:recipe.id,stepId:createdStep.id,name:output.name},select:{id:true}});
          outputIds.set(output.key,saved.id);
        }
        for (const usage of step.ingredients ?? []) {
          const recipeIngredientId = ingredientIds.get(usage.ingredientKey);
          if (recipeIngredientId === undefined) {
            // Подстраховка: schema уже проверяет этот случай до транзакции.
            throw new Error(`Не найден ingredientKey: ${usage.ingredientKey}`);
          }
          await tx.stepIngredientUsage.create({
            data: {
              recipeId: recipe.id,
              stepId: createdStep.id,
              recipeIngredientId,
              fraction: usage.fraction == null ? null : usage.fraction.toFixed(6),
            },
          });
        }
      }
      return { id: recipe.id, slug: recipe.slug };
    }, { timeout: 20_000 });
  }

  if (options.mode === "replace-seeded") return persist(options.seedSlug);
  if (options.mode === "update-owned") return persist(options.slug);

  // При коллизии повторяем ВСЮ транзакцию с новым slug, а не запрос внутри неё.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await persist(`recipe-${randomUUID()}`);
    } catch (cause) {
      const target = cause instanceof Prisma.PrismaClientKnownRequestError
        ? cause.meta?.target : undefined;
      if (!(cause instanceof Prisma.PrismaClientKnownRequestError) || cause.code !== "P2002" ||
          !(Array.isArray(target) && target.length === 1 && target[0] === "slug")) throw cause;
    }
  }
  throw new RecipeWriteError(409, "Не удалось назначить уникальный адрес рецепта. Повторите попытку.");
}

// Только сервер: каскадные FK удаляют состав, шаги и избранное.
// Общие IngredientMeasurement и справочники намеренно не удаляем.
export async function deleteOwnedRecipe(slug: string, authorId: string): Promise<void> {
  if (!isRecipeSlug(slug)) throw new RecipeWriteError(400, "Некорректный идентификатор рецепта.");
  await prisma.$transaction(async (tx) => {
    const result = await tx.recipe.deleteMany({ where: { slug, authorId } });
    if (result.count === 0) await missingOrForbidden(tx, slug);
  });
}
