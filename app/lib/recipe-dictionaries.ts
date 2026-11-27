import { cache } from "react";
import { Cuisine } from "@prisma/client";
import { prisma } from "./prisma";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../types/recipes";

// React cache переиспользует результат в рамках серверного рендера,
// а не сохраняет справочник между запросами. Seed здесь не используется.
export const getIngredientOptions = cache(async (): Promise<IngredientOptionDTO[]> => {
  return prisma.ingredient.findMany({
    select: { id: true, name: true, parentId: true },
    orderBy: { id: "asc" },
  });
});

// Кухни — enum схемы, а не строки отдельной таблицы.
export const cuisineOptions = Object.values(Cuisine);

// Актуальные подписи и наличие единиц берём из PostgreSQL.
export const getMeasurementUnitOptions = cache(async (): Promise<MeasurementUnitOptionDTO[]> => {
  return prisma.measurementUnit.findMany({
    select: { code: true, name: true, kind: true },
    orderBy: { code: "asc" },
  });
});
