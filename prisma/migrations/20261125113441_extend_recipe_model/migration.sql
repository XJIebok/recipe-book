-- Расширение перечня категорий кухни.
ALTER TYPE "Cuisine" ADD VALUE 'FRENCH';
ALTER TYPE "Cuisine" ADD VALUE 'CHINESE';
ALTER TYPE "Cuisine" ADD VALUE 'JAPANESE';
ALTER TYPE "Cuisine" ADD VALUE 'KOREAN';
ALTER TYPE "Cuisine" ADD VALUE 'INDIAN';
ALTER TYPE "Cuisine" ADD VALUE 'GEORGIAN';
ALTER TYPE "Cuisine" ADD VALUE 'ARMENIAN';
ALTER TYPE "Cuisine" ADD VALUE 'UZBEK';
ALTER TYPE "Cuisine" ADD VALUE 'MEXICAN';
ALTER TYPE "Cuisine" ADD VALUE 'AMERICAN';
ALTER TYPE "Cuisine" ADD VALUE 'GREEK';
ALTER TYPE "Cuisine" ADD VALUE 'TURKISH';
ALTER TYPE "Cuisine" ADD VALUE 'SPANISH';
ALTER TYPE "Cuisine" ADD VALUE 'GERMAN';
ALTER TYPE "Cuisine" ADD VALUE 'THAI';
ALTER TYPE "Cuisine" ADD VALUE 'VIETNAMESE';

-- Добавление иерархии ингредиентов.
ALTER TABLE "Ingredient"
ADD COLUMN "parentId" VARCHAR(100);

-- Добавление авторства рецептов.
ALTER TABLE "Recipe"
ADD COLUMN "authorId" UUID;

-- Индексы для поиска.
CREATE INDEX "Ingredient_parentId_idx"
ON "Ingredient"("parentId");

CREATE INDEX "Recipe_authorId_idx"
ON "Recipe"("authorId");

-- Связь рецепта с его автором.
ALTER TABLE "Recipe"
ADD CONSTRAINT "Recipe_authorId_fkey"
FOREIGN KEY ("authorId")
REFERENCES "User"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

-- Самоссылочная связь ингредиентов.
ALTER TABLE "Ingredient"
ADD CONSTRAINT "Ingredient_parentId_fkey"
FOREIGN KEY ("parentId")
REFERENCES "Ingredient"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- Уникальный индекс IngredientMeasurement_combination_unique_idx
-- из предыдущей миграции намеренно сохраняется.
-- Он необходим для NULLS NOT DISTINCT и ON CONFLICT.