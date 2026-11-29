-- Добавляющая миграция: старые рецепты не изменяются.
CREATE TYPE "OutputUsageKind" AS ENUM ('FRACTION', 'EXACT', 'RANGE', 'QUALITATIVE', 'REMAINING', 'UNSPECIFIED');
CREATE TABLE "StepOutput" (
    "id" SERIAL NOT NULL,
    "recipeId" INTEGER NOT NULL,
    "stepId" INTEGER NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    CONSTRAINT "StepOutput_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StepOutput_name_chk" CHECK (btrim("name") <> '')
);
CREATE TABLE "StepOutputUsage" (
    "id" SERIAL NOT NULL,
    "recipeId" INTEGER NOT NULL,
    "stepId" INTEGER NOT NULL,
    "outputId" INTEGER NOT NULL,
    "kind" "OutputUsageKind" NOT NULL,
    "fraction" DECIMAL(8,6),
    "amount" DECIMAL(12,3),
    "maxAmount" DECIMAL(12,3),
    "unitCode" VARCHAR(32),
    CONSTRAINT "StepOutputUsage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StepOutputUsage_shape_chk" CHECK (
      CASE "kind"
        WHEN 'FRACTION' THEN "fraction" IS NOT NULL AND "fraction" > 0 AND "fraction" <= 1 AND "amount" IS NULL AND "maxAmount" IS NULL AND "unitCode" IS NULL
        WHEN 'EXACT' THEN "fraction" IS NULL AND "amount" IS NOT NULL AND "amount" > 0 AND "maxAmount" IS NULL AND "unitCode" IS NOT NULL
        WHEN 'RANGE' THEN "fraction" IS NULL AND "amount" IS NOT NULL AND "amount" > 0 AND "maxAmount" IS NOT NULL AND "maxAmount" > "amount" AND "unitCode" IS NOT NULL
        WHEN 'QUALITATIVE' THEN "fraction" IS NULL AND "amount" IS NULL AND "maxAmount" IS NULL AND "unitCode" IS NOT NULL
        ELSE "fraction" IS NULL AND "amount" IS NULL AND "maxAmount" IS NULL AND "unitCode" IS NULL
      END
    ),
    CONSTRAINT "StepOutputUsage_finite_chk" CHECK (
      ("amount" IS NULL OR "amount" <> 'NaN'::numeric) AND
      ("maxAmount" IS NULL OR "maxAmount" <> 'NaN'::numeric)
    )
);
CREATE UNIQUE INDEX "StepOutput_id_recipeId_key" ON "StepOutput"("id", "recipeId");
CREATE INDEX "StepOutput_stepId_recipeId_idx" ON "StepOutput"("stepId", "recipeId");
CREATE UNIQUE INDEX "StepOutputUsage_stepId_outputId_key" ON "StepOutputUsage"("stepId", "outputId");
CREATE INDEX "StepOutputUsage_outputId_recipeId_idx" ON "StepOutputUsage"("outputId", "recipeId");
CREATE INDEX "StepOutputUsage_unitCode_idx" ON "StepOutputUsage"("unitCode");
ALTER TABLE "StepOutput" ADD CONSTRAINT "StepOutput_stepId_recipeId_fkey" FOREIGN KEY ("stepId", "recipeId") REFERENCES "RecipeStep"("id", "recipeId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StepOutputUsage" ADD CONSTRAINT "StepOutputUsage_stepId_recipeId_fkey" FOREIGN KEY ("stepId", "recipeId") REFERENCES "RecipeStep"("id", "recipeId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StepOutputUsage" ADD CONSTRAINT "StepOutputUsage_outputId_recipeId_fkey" FOREIGN KEY ("outputId", "recipeId") REFERENCES "StepOutput"("id", "recipeId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StepOutputUsage" ADD CONSTRAINT "StepOutputUsage_unitCode_fkey" FOREIGN KEY ("unitCode") REFERENCES "MeasurementUnit"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Повторно используем существующую проверку числовой/качественной единицы.
CREATE TRIGGER "StepOutputUsage_check_kind_trg"
    BEFORE INSERT OR UPDATE OF "unitCode", "amount", "maxAmount", "kind"
    ON "StepOutputUsage" FOR EACH ROW WHEN (NEW."unitCode" IS NOT NULL)
    EXECUTE FUNCTION "check_ingredient_measurement_kind"();
CREATE OR REPLACE FUNCTION "prevent_used_unit_kind_change"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."kind" IS DISTINCT FROM NEW."kind" AND (
        EXISTS (SELECT 1 FROM "IngredientMeasurement" WHERE "unitCode" = OLD."code") OR
        EXISTS (SELECT 1 FROM "StepOutputUsage" WHERE "unitCode" = OLD."code")
    ) THEN
        RAISE EXCEPTION 'Нельзя менять вид используемой единицы %', OLD."code" USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

-- Проверяем порядок при записи связей и при прямом SQL-изменении шагов.
-- Отложенная проверка читает итоговое состояние транзакции, в том числе
-- при перестановке шагов или каскадном удалении. API проверяет раньше через Zod.
CREATE FUNCTION "check_output_usage_order"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    rid integer;
    usage_id integer;
BEGIN
    rid := NEW."recipeId";
    IF TG_TABLE_NAME = 'StepOutputUsage' THEN usage_id := NEW."id"; END IF;
    IF EXISTS (
      SELECT 1 FROM "StepOutputUsage" u
      JOIN "StepOutput" o ON (o."id", o."recipeId") = (u."outputId", u."recipeId")
      JOIN "RecipeStep" source ON (source."id", source."recipeId") = (o."stepId", o."recipeId")
      JOIN "RecipeStep" target ON (target."id", target."recipeId") = (u."stepId", u."recipeId")
      WHERE u."recipeId" = rid AND (usage_id IS NULL OR u."id" = usage_id)
        AND source."position" >= target."position"
    ) THEN RAISE EXCEPTION 'Заготовка должна быть получена на предыдущем шаге' USING ERRCODE = '23514'; END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER "StepOutputUsage_order_trg" AFTER INSERT OR UPDATE ON "StepOutputUsage"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_output_usage_order"();
CREATE CONSTRAINT TRIGGER "StepOutput_order_trg" AFTER UPDATE ON "StepOutput"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_output_usage_order"();
CREATE CONSTRAINT TRIGGER "RecipeStep_output_order_trg" AFTER UPDATE ON "RecipeStep"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_output_usage_order"();
