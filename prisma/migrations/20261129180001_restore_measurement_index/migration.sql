-- Restore the custom NULLS NOT DISTINCT index removed by the applied
-- 20261129154654 migration. Keep all applied migrations unchanged.
CREATE UNIQUE INDEX "IngredientMeasurement_combination_unique_idx"
    ON "IngredientMeasurement" ("ingredientId", "unitCode", "amount", "maxAmount")
    NULLS NOT DISTINCT;
