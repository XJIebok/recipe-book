import { isPublicRecipeImage } from "../recipe-images/paths";
import { z } from "zod";
import { NUMERIC_UNITS, QUALITATIVE_UNITS } from "./units";
import { CUISINES } from "../../data/cuisines";

// PostgreSQL DECIMAL(12,3) хранит не более 9 цифр перед точкой
// и 3 цифр после. Не округляем внешние данные молча.
const DECIMAL_MAX = 999_999_999.999;
const fitsScale = (value: number, digits: number): boolean => {
  const factor = 10 ** digits;
  return Math.abs(value - Math.round(value * factor) / factor) < 1e-10;
};

const dbAmount = z.number().finite().min(0.001).max(DECIMAL_MAX).refine(
  (value) => fitsScale(value, 3),
  "Допускается не более 3 знаков после запятой",
);

export const stepFractionSchema = z.number().finite().gt(0).lte(1).refine(
  (value) => fitsScale(value, 6) && Math.round(value * 1_000_000) > 0,
  "Доля должна помещаться в DECIMAL(8,6)",
);

const exactQuantity = z.object({
  type: z.literal("exact"),
  amount: dbAmount,
  unit: z.enum(NUMERIC_UNITS),
}).strict();

const rangeQuantity = z.object({
  type: z.literal("range"),
  min: dbAmount,
  max: dbAmount,
  unit: z.enum(NUMERIC_UNITS),
}).strict().refine((quantity) => quantity.max > quantity.min, {
  message: "Верхняя граница диапазона должна быть больше нижней",
  path: ["max"],
});

const qualitativeQuantity = z.object({
  type: z.literal("qualitative"),
  value: z.enum(QUALITATIVE_UNITS),
}).strict();

export const quantitySchema = z.union([
  exactQuantity,
  rangeQuantity,
  qualitativeQuantity,
]);

const localKey = z.string().trim().min(1).max(100).regex(
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  "Используйте строчные латинские буквы, цифры и дефисы",
);

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const recipeIngredientSchema = z.object({
  // Локальный ключ в JSON. Не является ID в PostgreSQL.
  key: localKey,
  ingredientId: localKey,
  // Используется лишь если новый ингредиент разрешено создать.
  ingredientName: z.string().trim().min(1).max(150).optional(),
  quantity: quantitySchema,
}).strict();

const stepUsageSchema = z.object({
  ingredientKey: localKey,
  // Отсутствие fraction означает «используется без указания расхода».
  fraction: stepFractionSchema.nullable().optional(),
}).strict();

export const outputNameSchema = z.string().trim().min(1, "Введите название заготовки").max(150).refine(value => !value.includes("\u0000"), "Недопустимый символ в названии");
export const outputSchema = z.object({ key: localKey, name: outputNameSchema }).strict();
export const outputQuantitySchema = z.union([
  exactQuantity, rangeQuantity, qualitativeQuantity,
  z.object({ type: z.literal("fraction"), fraction: stepFractionSchema }).strict(),
  z.object({ type: z.literal("remaining") }).strict(),
  z.object({ type: z.literal("unspecified") }).strict(),
]);
export const outputUsageSchema = z.object({ outputKey: localKey, quantity: outputQuantitySchema }).strict();

export const recipeStepSchema = z.object({
  description: z.string().trim().min(1).max(10_000),
  image: optionalText(2048),
  imageAlt: optionalText(1000),
  durationMinutes: z.number().int().nonnegative().max(2_147_483_647).nullable().optional(),
  ingredients: z.array(stepUsageSchema).max(500).optional(),
  outputs: z.array(outputSchema).max(500).optional(),
  outputUsages: z.array(outputUsageSchema).max(500).optional(),
}).strict();

export const recipeImportSchema = z.object({
  formatVersion: z.union([z.literal(1), z.literal(2)]),
  title: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(1).max(10_000),
  cuisine: z.enum(CUISINES).nullable().optional(),
  baseServings: z.number().int().positive().max(2_147_483_647),
  cookingTimeMinutes: z.number().int().nonnegative().max(2_147_483_647),
  image: optionalText(2048),
  imageAlt: optionalText(1000),
  videoUrl: optionalText(2048),
  ingredients: z.array(recipeIngredientSchema).min(1).max(500),
  steps: z.array(recipeStepSchema).min(1).max(500),
}).strict().superRefine((recipe, context) => {
  // PostgreSQL TEXT/VARCHAR не допускают нулевой символ.
  const texts = [recipe.title, recipe.summary, recipe.image, recipe.imageAlt, recipe.videoUrl,
    ...recipe.ingredients.map((item) => item.ingredientName),
    ...recipe.steps.flatMap((step) => [step.description, step.image, step.imageAlt])];
  if (texts.some((value) => value?.includes("\u0000"))) {
    context.addIssue({ code: "custom", message: "Текст содержит недопустимый нулевой символ." });
  }
  const byKey = new Map(recipe.ingredients.map((item) => [item.key, item]));
  const seenKeys = new Set<string>();
  const seenMeasurements = new Set<string>();

  recipe.ingredients.forEach((item, index) => {
    if (seenKeys.has(item.key)) {
      context.addIssue({
        code: "custom", path: ["ingredients", index, "key"],
        message: `Повторяется локальный ключ ингредиента: ${item.key}`,
      });
    }
    seenKeys.add(item.key);

    // RecipeIngredient в БД уникален по (recipeId, measurementId).
    const signature = ingredientMeasurementSignature(item);
    if (seenMeasurements.has(signature)) {
      context.addIssue({
        code: "custom", path: ["ingredients", index],
        message: "Дублируется одинаковое количество одного ингредиента в рецепте",
      });
    }
    seenMeasurements.add(signature);
  });

  const outputPositions = new Map<string, number>();
  recipe.steps.forEach((step, stepIndex) => {
    if (recipe.formatVersion === 1 && (step.outputs !== undefined || step.outputUsages !== undefined)) {
      context.addIssue({ code: "custom", path: ["steps", stepIndex], message: "Заготовки требуют formatVersion: 2." });
    }
    (step.outputs ?? []).forEach((output, outputIndex) => {
      if (outputPositions.has(output.key)) context.addIssue({code: "custom", path: ["steps", stepIndex, "outputs", outputIndex, "key"], message: "Повторяется ключ заготовки."});
      else outputPositions.set(output.key, stepIndex);
    });
  });
  recipe.steps.forEach((step, stepIndex) => {
    const usedOutputs = new Set<string>();
    (step.outputUsages ?? []).forEach((usage, usageIndex) => {
      const path = ["steps", stepIndex, "outputUsages", usageIndex, "outputKey"];
      const source = outputPositions.get(usage.outputKey);
      if (source === undefined || source >= stepIndex) context.addIssue({code:"custom",path,message:source === undefined ? "Заготовка не найдена." : "Заготовка должна быть получена на предыдущем шаге."});
      if (usedOutputs.has(usage.outputKey)) context.addIssue({code:"custom",path,message:"Заготовка дважды указана на одном шаге."});
      usedOutputs.add(usage.outputKey);
    });
    const usedKeys = new Set<string>();
    (step.ingredients ?? []).forEach((usage, usageIndex) => {
      const path = ["steps", stepIndex, "ingredients", usageIndex];
      const ingredient = byKey.get(usage.ingredientKey);
      if (!ingredient) {
        context.addIssue({
          code: "custom", path: [...path, "ingredientKey"],
          message: `Ингредиент с ключом ${usage.ingredientKey} не найден в этом рецепте`,
        });
      }
      if (usedKeys.has(usage.ingredientKey)) {
        context.addIssue({
          code: "custom", path: [...path, "ingredientKey"],
          message: "Ингредиент дважды указан в одном шаге",
        });
      }
      usedKeys.add(usage.ingredientKey);
      if (ingredient?.quantity.type === "qualitative" && usage.fraction != null) {
        context.addIssue({
          code: "custom", path: [...path, "fraction"],
          message: "Для качественного количества долю не задаём",
        });
      }
    });
  });
});

export type RecipeImportInput = z.infer<typeof recipeImportSchema>;
export type RecipeImportIngredient = RecipeImportInput["ingredients"][number];

// Одна и та же проверка дубликатов в редакторе и при серверном сохранении.
export function ingredientMeasurementSignature(item: RecipeImportIngredient): string {
  const q = item.quantity;
  return q.type === "qualitative"
    ? `${item.ingredientId}|${q.value}|null|null`
    : q.type === "exact"
      ? `${item.ingredientId}|${q.unit}|${q.amount.toFixed(3)}|null`
      : `${item.ingredientId}|${q.unit}|${q.min.toFixed(3)}|${q.max.toFixed(3)}`;
}

export function parseRecipeImport(data: unknown): RecipeImportInput {
  return recipeImportSchema.parse(data);
}

// Дополнительная граница доверия для публикации через веб-API.
// Локальный seed/CLI остаются совместимыми. Разрешены статические и загруженные фотографии.
export function validatePublicMedia(recipe: unknown): void {
  z.object({
    image: publicImage,
    videoUrl: publicVideo,
    steps: z.array(z.object({ image: publicImage })),
  }).parse(recipe);
}

const publicImage = z.string().refine(
  isPublicRecipeImage,
  "Фото должно быть локальным изображением рецепта.",
).nullable().optional();

const publicVideo = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return value.startsWith("https://") && url.protocol === "https:" && !url.username && !url.password && !/\s/.test(value);
  } catch { return false; }
}, "Видео должно иметь корректный HTTPS-адрес.").nullable().optional();
