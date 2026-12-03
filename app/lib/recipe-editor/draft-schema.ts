import { z } from "zod";
import { CUISINES } from "../../data/cuisines";
import { NUMERIC_UNITS, QUALITATIVE_UNITS } from "../recipe-import/units";
import type { DraftRecord } from "../../types/recipe-draft";
import { EDITOR_SECTIONS } from "../../types/recipe-draft";

// Проверяем форму локального черновика, а не его готовность к публикации.
const media = { image: z.string().nullable(), imageAlt: z.string(), imageFile: z.instanceof(Blob).nullable() };
const quantity = z.discriminatedUnion("type", [
  z.object({ type: z.literal("exact"), amount: z.string(), unit: z.enum(NUMERIC_UNITS) }),
  z.object({ type: z.literal("range"), min: z.string(), max: z.string(), unit: z.enum(NUMERIC_UNITS) }),
  z.object({ type: z.literal("qualitative"), value: z.enum(QUALITATIVE_UNITS) }),
]);
const outputQuantity = z.union([quantity,
  z.object({ type: z.literal("fraction"), percent: z.string() }),
  z.object({ type: z.literal("remaining") }),
  z.object({ type: z.literal("unspecified") }),
]);
const schema = z.object({
  version: z.literal(1), ownerId: z.string().min(1), id: z.string().min(1), targetSlug: z.string().nullable(),
  createdAt: z.number().finite(), updatedAt: z.number().finite(), revision: z.number().int().nonnegative(),
  mode: z.enum(["steps", "all"]), section: z.enum(EDITOR_SECTIONS),
  draft: z.object({
    ...media, title: z.string(), summary: z.string(), cuisine: z.union([z.literal(""), z.enum(CUISINES)]),
    baseServings: z.string(), cookingTimeMinutes: z.string(), videoUrl: z.string(),
    ingredients: z.array(z.object({ key: z.string(), ingredientId: z.string(), quantity })),
    steps: z.array(z.object({ ...media, key: z.string(), description: z.string(), durationMinutes: z.string(),
      outputs: z.array(z.object({key:z.string(),name:z.string()})).optional(),
      outputUsages: z.array(z.object({outputKey:z.string(),quantity:outputQuantity})).optional(),
      ingredients: z.array(z.object({ ingredientKey: z.string(), fraction: z.string(), fractionFormat: z.literal("percent").optional() })) })),
  }),
});
export function parseDraftRecord(value: unknown): DraftRecord { return schema.parse(value); }
