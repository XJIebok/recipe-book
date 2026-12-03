import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getIngredientOptions } from "./recipe-dictionaries";
import { buildChildrenIndex, collectDescendantIds } from "./ingredient-hierarchy";
import { escapeLike } from "./recipe-search-params";
import { RecipeFilterError } from "../validation/recipe-filters";
import { NUMERIC_UNITS, QUALITATIVE_UNITS } from "./recipe-import/units";
import type {
  RecipeCardDTO,
  PreparationUsageAmount,
  RecipeDetailsDTO,
  RecipeIngredientDTO,
  RecipeFilters,
  RecipeScope,
} from "../types/recipes";

// Выбираем только необходимые поля. Email и passwordHash автора не нужны.
const cardSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  cuisine: true,
  baseServings: true,
  cookingTimeMinutes: true,
  image: true,
  imageAlt: true,
  author: { select: { id: true, name: true } },
} satisfies Prisma.RecipeSelect;

const detailsSelect = {
  ...cardSelect,
  videoUrl: true,
  ingredients: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      measurement: {
        select: {
          ingredient: { select: { id: true, name: true } },
          unit: { select: { code: true, kind: true } },
          amount: true,
          maxAmount: true,
        },
      },
    },
  },
  steps: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      position: true,
      description: true,
      image: true,
      imageAlt: true,
      durationMinutes: true,
      outputs: {orderBy:{id:"asc"},select:{id:true,name:true}},
      outputUsages: {orderBy:{id:"asc"},select:{outputId:true,kind:true,fraction:true,amount:true,maxAmount:true,unitCode:true}},
      usages: {
        orderBy: { id: "asc" },
        select: { recipeIngredientId: true, fraction: true },
      },
    },
  },
} satisfies Prisma.RecipeSelect;

type CardRow = Prisma.RecipeGetPayload<{ select: typeof cardSelect }>;
type DetailsRow = Prisma.RecipeGetPayload<{ select: typeof detailsSelect }>;
type MeasurementRow = DetailsRow["ingredients"][number]["measurement"];

function toOutputQuantity(row: DetailsRow["steps"][number]["outputUsages"][number]): PreparationUsageAmount {
  if(row.kind==="FRACTION" && row.fraction!==null)return {type:"fraction",fraction:row.fraction.toNumber()};
  if(row.kind==="REMAINING")return {type:"remaining"};
  if(row.kind==="UNSPECIFIED")return {type:"unspecified"};
  if(row.kind==="QUALITATIVE") {
    const value=QUALITATIVE_UNITS.find(code=>code===row.unitCode);
    if(value)return {type:"qualitative",value};
  }
  const unit=NUMERIC_UNITS.find(code=>code===row.unitCode);
  if(unit && row.amount!==null) {
    if(row.kind==="EXACT")return {type:"exact",amount:row.amount.toNumber(),unit};
    if(row.kind==="RANGE" && row.maxAmount!==null)return {type:"range",min:row.amount.toNumber(),max:row.maxAmount.toNumber(),unit};
  }
  throw new Error("Некорректный расход заготовки в БД.");
}

// Восстанавливаем exact / range / qualitative из нормализованной модели БД.
function toQuantity(measurement: MeasurementRow): RecipeIngredientDTO["quantity"] {
  const { unit, amount, maxAmount } = measurement;

  if (unit.kind === "QUALITATIVE") {
    const value = QUALITATIVE_UNITS.find((code) => code === unit.code);
    if (!value || amount !== null || maxAmount !== null) {
      throw new Error("Некорректное качественное количество в БД.");
    }
    return { type: "qualitative", value };
  }

  const numericUnit = NUMERIC_UNITS.find((code) => code === unit.code);
  if (!numericUnit || amount === null) {
    throw new Error("Некорректное числовое количество в БД.");
  }

  if (maxAmount !== null) {
    return {
      type: "range",
      min: amount.toNumber(),
      max: maxAmount.toNumber(),
      unit: numericUnit,
    };
  }

  return { type: "exact", amount: amount.toNumber(), unit: numericUnit };
}

// Один запрос для избранного всего списка; гость не обращается к FavoriteRecipe.
async function getFavoriteIds(
  userId: string | null,
  recipeIds: number[],
): Promise<Set<number>> {
  if (!userId || recipeIds.length === 0) return new Set<number>();

  const favorites = await prisma.favoriteRecipe.findMany({
    where: { userId, recipeId: { in: recipeIds } },
    select: { recipeId: true },
  });
  return new Set(favorites.map((item) => item.recipeId));
}

function toCardDTO(row: CardRow, favoriteIds: Set<number>): RecipeCardDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    cuisine: row.cuisine,
    baseServings: row.baseServings,
    cookingTimeMinutes: row.cookingTimeMinutes,
    image: row.image,
    imageAlt: row.imageAlt,
    author: row.author,
    isFavorite: favoriteIds.has(row.id),
  };
}

// userId передаётся только серверным кодом после проверки сессии.
export async function getRecipeCards(
  userId: string | null = null,
  scope: RecipeScope = "all",
  filters: RecipeFilters = {},
): Promise<RecipeCardDTO[]> {
  // Даже при прямом вызове серверной функции защищаем персональные списки.
  if (scope !== "all" && !userId) {
    throw new Error("Для получения персональных рецептов необходима авторизация.");
  }

  const where: Prisma.RecipeWhereInput = scope === "favorites" && userId
    ? { favorites: { some: { userId } } }
    : scope === "mine" && userId ? { authorId: userId } : {};

  if (filters.q) where.title = { contains: escapeLike(filters.q), mode: "insensitive" };
  if (filters.cuisine) where.cuisine = filters.cuisine;

  if (filters.ingredientIds?.length) {
    const dictionary = await getIngredientOptions();
    const known = new Set(dictionary.map(({ id }) => id));
    const index = buildChildrenIndex(dictionary);
    const conditions: Prisma.RecipeWhereInput[] = [];
    for (const id of new Set(filters.ingredientIds)) {
      if (!known.has(id)) throw new RecipeFilterError("Выбранный ингредиент отсутствует в справочнике.");
      conditions.push({
        ingredients: { some: { measurement: { ingredientId: { in: collectDescendantIds(id, index) } } } },
      });
    }
    // Каждому фильтру соответствует собственное EXISTS/some, а не общий OR.
    where.AND = conditions;
  }

  const rows = await prisma.recipe.findMany({
    where,
    orderBy: { id: "asc" },
    select: cardSelect,
  });
  // Для отфильтрованного списка связь уже проверена в WHERE.
  const favoriteIds = scope === "favorites"
    ? new Set(rows.map((row) => row.id))
    : await getFavoriteIds(userId, rows.map((row) => row.id));
  return rows.map((row) => toCardDTO(row, favoriteIds));
}

export async function getRecipeDetails(
  slug: string,
  userId: string | null = null,
): Promise<RecipeDetailsDTO | null> {
  const row = await prisma.recipe.findUnique({
    where: { slug },
    select: detailsSelect,
  });
  if (!row) return null;

  const favoriteIds = await getFavoriteIds(userId, [row.id]);

  return {
    ...toCardDTO(row, favoriteIds),
    videoUrl: row.videoUrl,
    ingredients: row.ingredients.map(({ id, measurement }) => ({
      id,
      ingredientId: measurement.ingredient.id,
      name: measurement.ingredient.name,
      quantity: toQuantity(measurement),
    })),
    steps: row.steps.map((step) => ({
      id: step.id,
      position: step.position,
      description: step.description,
      image: step.image,
      imageAlt: step.imageAlt,
      durationMinutes: step.durationMinutes,
      outputs:step.outputs,
      outputUsages:step.outputUsages.map(usage=>({outputId:usage.outputId,quantity:toOutputQuantity(usage)})),
      ingredients: step.usages.map((usage) => ({
        recipeIngredientId: usage.recipeIngredientId,
        fraction: usage.fraction?.toNumber() ?? null,
      })),
    })),
  };
}
