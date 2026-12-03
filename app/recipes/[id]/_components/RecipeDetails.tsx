// Реализует интерактивное отображение ингредиентов и этапов приготовлени,
// а также локальный пересчёт количества ингредиентов без повторного получения рецепта.
"use client";

import RecipeImage from "../../../ui/RecipeView/RecipeImage";
import { useEffect, useRef, useState } from "react";
import type { IngredientQuantity } from "../../../data/recipes";
import type { RecipeViewData, ViewIngredient } from "../../../types/recipe-view";
import {
  createInitialQuantities,
  getStepQuantity,
  scaleQuantity,
  recalculateRecipe,
  type RecipeQuantities,
} from "../../../lib/recipe-calculations";
import styles from "./RecipeDetails.module.css";

// Описываем данные, которые серверная страница передаёт криентскому компоненту.
type RecipeDetailsProps = {
  recipe: RecipeViewData;
};

// Определение двух режимов изменения количества:
// только выбранный ингредиент или пропорциональный пересчёт всего рецепта.
type RecalculationMode = "single" | "all";

// Хранение состояня редактированрия одного ингредиента
type EditingState = {
  ingredientId: number;
  mode: RecalculationMode;
  value: string;
  error: string;
};

// Сопоставление внутренних обозначений единиц измерения с текстом для интерфейса
const unitLabels = {
  g: "г",
  kg: "кг",
  ml: "мл",
  l: "л",
  tsp: "ч. л.",
  tbsp: "ст. л.",
  piece: "шт.",
  clove: "зубчик",
  pinch: "щепотка",
  slice: "ломтик",
} as const;

// Сопоставление ненормированного количества с понятными пользователю подписями
const qualitativeLabels = {
  "to-taste": "по вкусу",
  "as-needed": "по необходимости",
  "for-frying": "для жарки",
  "for-greasing": "для смазывания",
  "for-serving": "для подачи",
} as const;

// Получение отображаемого названия ингредиента из общего справачника
function getIngredientName(
  recipeIngredient: ViewIngredient,
): string {
  return recipeIngredient.name;
}

// Форматирование количества порций:
// целые значения выводятся как число, а заметно дробные как диапазон.
function formatServings(value: number | null): string {
  if (value === null) return "Не указано";
  const rounded = Math.round(value);

  if (Math.abs(value - rounded) < 0.05) {
    return String(rounded);
  }

  return `${Math.floor(value)}–${Math.ceil(value)}`;
}

// Форматирование количества с учётом единицы измерения
// В состоянии сохраняется точное число, округление применяется только при выводе
function formatAmount(
  value: number,
  unit: keyof typeof unitLabels,
): string {
  switch (unit) {
    case "g":
    case "ml":
    case "pinch":
      return String(Math.round(value));

    case "piece":
    case "clove":
    case "slice":
    case "tsp":
    case "tbsp":
      return Number(value.toFixed(1)).toString();

    case "kg":
    case "l":
      return Number(value.toFixed(2)).toString();

    default:
      return Number(value.toFixed(2)).toString();
  }
}

// Форматирование итоговой строки количества для точных,
// диапазонных и ненормированных ингредиентов
function formatQuantity(quantity: IngredientQuantity): string {
  if (quantity.type === "qualitative") {
    return qualitativeLabels[quantity.value];
  }

  const unit = unitLabels[quantity.unit];

  if (quantity.type === "range") {
    return `${formatAmount(
      quantity.min,
      quantity.unit,
    )}–${formatAmount(
      quantity.max,
      quantity.unit,
    )} ${unit}`;
  }

  return `${formatAmount(
    quantity.amount,
    quantity.unit,
  )} ${unit}`;
}

function formatOutputNumber(value:number):string {
  if(value>0&&value<0.001)return "< 0,001";
  const formatted=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:3}).format(value);
  return Math.abs(value-Math.round(value*1000)/1000)>1e-10?`≈ ${formatted}`:formatted;
}

// Сравнение исходного и текущего количества, чтобы определить,
// изменялся ли пользователем ингредиент
function quantityChanged(
  original: IngredientQuantity | null,
  current: IngredientQuantity | null,
): boolean {
  if (!original || !current) return original !== current;
  if (original.type !== current.type) {
    return true;
  }

  if (
    original.type === "exact" &&
    current.type === "exact"
  ) {
    return original.amount !== current.amount;
  }

  if (
    original.type === "range" &&
    current.type === "range"
  ) {
    return (
      original.min !== current.min ||
      original.max !== current.max
    );
  }

  if (
    original.type === "qualitative" &&
    current.type === "qualitative"
  ) {
    return original.value !== current.value;
  }

  return false;
}

// Объявление клиентского компонента с интерактивным состоянием рецепта
export default function RecipeDetails({
  recipe,
}: RecipeDetailsProps) {
  // Хранение текущего кол-ва ингредиентов отдельно от исходных данных рецепта
  const [quantities, setQuantities] = useState<
    RecipeQuantities
  >(() => createInitialQuantities(recipe));

  // Хранение текущего расчётного коли-ва порций после пропорциональных изменений
  const [currentServings, setCurrentServings] =
    useState(recipe.baseServings);

  const outputNames = new Map(recipe.steps.flatMap(step=>(step.outputs??[]).map(output=>[output.id,output.name] as const)));
  const outputFactor = recipe.baseServings && currentServings !== null ? currentServings / recipe.baseServings : 1;
  // Хранение id ингредиента, для которого открыто меню действий
  const [openMenuId, setOpenMenuId] =
    useState<number | null>(null);

  const openActionsRef = useRef<HTMLDivElement>(null);

  // Меню действий не модальное: Tab свободно перемещает фокус,
  // а клик вне меню или уход фокуса в другое окно закрывает его.
  useEffect(() => {
    if (openMenuId === null) return;

    const actions = openActionsRef.current;
    if (!actions) return;

    actions.querySelector<HTMLButtonElement>("[data-first-action]")?.focus();

    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !actions?.contains(event.target)) {
        setOpenMenuId((current) => current === openMenuId ? null : current);
      }
    }

    function closeOnWindowBlur() {
      setOpenMenuId((current) => current === openMenuId ? null : current);
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer, true);
    window.addEventListener("blur", closeOnWindowBlur);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer, true);
      window.removeEventListener("blur", closeOnWindowBlur);
    };
  }, [openMenuId]);

  // Хранение данных текущего редактируемого количества
  const [editing, setEditing] =
    useState<EditingState | null>(null);

  // Проверка, отличается ли хотя бы одно текущее кол-во от исходного 
  // (для кнопки сброса)
  const hasChanges = currentServings !== recipe.baseServings || recipe.ingredients.some((ingredient) =>
    quantityChanged(
      ingredient.quantity,
      quantities[ingredient.id] ?? ingredient.quantity,
    ),
  );

  // Перевод выбранного ингредиента в режим редактирования
  // запоминание выбранного способа пересчёта
  function startEditing(
    ingredient: ViewIngredient,
    mode: RecalculationMode,
  ) {
    const quantity =
      quantities[ingredient.id] ?? ingredient.quantity;

    if (quantity?.type !== "exact") {
      return;
    }

    setOpenMenuId(null);

    setEditing({
      ingredientId: ingredient.id,
      mode,
      value: String(quantity.amount),
      error: "",
    });
  }

  // Применения введённого количества
  // В режиме single изменяется только выбранный ингредиент,
  // а в режиме all вычисляется коэффициент и масштабируется весь рецепт
  function applyEditing() {
    if (!editing) {
      return;
    }

    const newAmount = Number(editing.value.replace(",", "."));

    // Не допускаются пустые, отрицательные и некорректные числовые значения
    if (!Number.isFinite(newAmount) || newAmount <= 0) {
      setEditing({
        ...editing,
        error: "Введите число больше нуля.",
      });
      return;
    }

    const ingredient = recipe.ingredients.find(
      (item) => item.id === editing.ingredientId,
    );

    if (!ingredient) {
      setEditing(null);
      return;
    }

    const currentQuantity =
      quantities[ingredient.id] ?? ingredient.quantity;

    if (currentQuantity?.type !== "exact") {
      setEditing(null);
      return;
    }

    if (editing.mode === "single") {
      setQuantities((current) => ({
        ...current,
        [ingredient.id]: {
          ...currentQuantity,
          amount: newAmount,
        },
      }));

      setEditing(null);
      return;
    }

    // Масштабируем текущие количества и порции локально, без HTTP-запросов.
    const next = currentServings === null || recipe.ingredients.some(item => item.quantity === null) ? null : recalculateRecipe(quantities, currentServings, ingredient.id, newAmount);
    const nextFactor = next && recipe.baseServings ? next.servings / recipe.baseServings : 1;
    const outputAmountsFit = Number.isFinite(nextFactor) && nextFactor > 0 && recipe.steps.every(step => (step.outputUsages ?? []).every(usage => {
      const q = usage.quantity;
      if(q.type === "exact") return Number.isFinite(q.amount * nextFactor) && q.amount * nextFactor > 0;
      if(q.type === "range") return Number.isFinite(q.max * nextFactor) && q.min * nextFactor > 0 && q.max * nextFactor > q.min * nextFactor;
      return true;
    }));
    if (!next || !outputAmountsFit) {
      setEditing({ ...editing, error: "Невозможно выполнить пересчёт с таким количеством." });
      return;
    }

    setQuantities(next.quantities);
    setCurrentServings(next.servings);
    setEditing(null);
  }

  // Возвращение всех количеств порций и числа порций к базовым
  function resetChanges() {
    setQuantities(createInitialQuantities(recipe));
    setCurrentServings(recipe.baseServings);
    setEditing(null);
    setOpenMenuId(null);
  }

  return (
    <>
      {/* Вывод интреактивного списка ингредиентов и управление пересчётом */}
      <section>
        <div className={styles.sectionHeader}>
          <div>
            <h2>Ингредиенты</h2>

            <p className={styles.servings}>
              Текущее количество порций:{" "}
              <strong>{formatServings(currentServings)}</strong>
            </p>
          </div>

          {/* Отображение кнопки сброса только фактического изменения рецепта */}
          {hasChanges ? (
            <button
              className={styles.resetButton}
              type="button"
              onClick={resetChanges}
            >
              Сбросить изменения
            </button>
          ) : null}
        </div>

        {recipe.ingredients.length === 0 && <p>Состав пока пуст.</p>}
        <ul className={styles.ingredientList}>
          {/* Построение строки для каждого ингредиента из исходного массива рецепта */}
          {recipe.ingredients.map((ingredient) => {
            const quantity =
              quantities[ingredient.id] ??
              ingredient.quantity;

            const isChanged = quantityChanged(
              ingredient.quantity,
              quantity,
            );

            const isEditing =
              editing?.ingredientId === ingredient.id;

            const canRecalculate =
              quantity?.type === "exact";

            return (
              <li
                className={
                  isChanged
                    ? `${styles.ingredientRow} ${styles.changed}`
                    : styles.ingredientRow
                }
                key={ingredient.id}
              >
                <span>
                  {getIngredientName(ingredient)}
                </span>

                <div className={styles.quantity}>
                  {isEditing &&
                  quantity?.type === "exact" ? (
                    <>
                      <input
                        className={styles.quantityInput}
                        type="number"
                        min="0.01"
                        step="any"
                        value={editing.value}
                        aria-label={`Количество ингредиента ${getIngredientName(
                          ingredient,
                        )}`}
                        onChange={(event) => {
                          setEditing({
                            ...editing,
                            value: event.target.value,
                            error: "",
                          });
                        }}
                        // Сразу выделяется старое значение, чтобы новое число можно было ввести без удаления
                        onFocus={(event) => {
                          event.currentTarget.select();
                        }}
                        // Enter применяет изменение через потерю фокуса,
                        // Escape отменяет текущее редактирование
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            event.currentTarget.blur();
                          }

                          if (event.key === "Escape") {
                            setEditing(null);
                          }
                        }}
                        onBlur={applyEditing}
                        autoFocus
                      />

                      <span>
                        {unitLabels[quantity.unit]}
                      </span>
                    </>
                  ) : (
                    <strong>
                      {quantity ? formatQuantity(quantity) : "Не указано"}
                    </strong>
                  )}

                  {isChanged ? (
                    <span className={styles.changedLabel}>
                      изменено
                    </span>
                  ) : null}
                </div>

                <div
                  className={styles.actions}
                  ref={openMenuId === ingredient.id ? openActionsRef : null}
                  onBlur={(event) => {
                    if (
                      !event.relatedTarget ||
                      !event.currentTarget.contains(event.relatedTarget as Node)
                    ) {
                      setOpenMenuId((current) =>
                        current === ingredient.id ? null : current,
                      );
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape" || openMenuId !== ingredient.id) {
                      return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.querySelector<HTMLButtonElement>("[data-menu-trigger]")?.focus();
                    setOpenMenuId(null);
                  }}
                  onMouseDown={(event) => {
                    // В Safari клик по кнопке может снять фокус, не
                    // передав его другой кнопке. Не закрываем меню до click.
                    if (openMenuId === ingredient.id && event.button === 0) {
                      event.preventDefault();
                    }
                  }}
                >
                  {canRecalculate ? (
                    <>
                      {/* Меню позволяет локальное изменение или пересчёт всего рецепта */}
                      <button
                        className={styles.menuButton}
                        type="button"
                        aria-label={`Изменить количество ингредиента ${getIngredientName(
                          ingredient,
                        )}`}
                        aria-expanded={
                          openMenuId === ingredient.id
                        }
                        data-menu-trigger
                        aria-controls={openMenuId === ingredient.id ? `ingredient-actions-${ingredient.id}` : undefined}
                        onClick={(event) => {
                          if (openMenuId === ingredient.id) {
                            event.currentTarget.focus();
                            setOpenMenuId(null);
                          } else {
                            setOpenMenuId(ingredient.id);
                          }
                        }}
                      >
                        ⋯
                      </button>

                      {openMenuId === ingredient.id ? (
                        <div
                          className={styles.actionMenu}
                          id={`ingredient-actions-${ingredient.id}`}
                          role="group"
                          aria-label={`Способ пересчёта: ${getIngredientName(ingredient)}`}
                        >
                          <button
                            type="button"
                            data-first-action
                            onClick={() =>
                              startEditing(
                                ingredient,
                                "single",
                              )
                            }
                          >
                            Изменить только этот ингредиент
                          </button>

                          <button
                            type="button"
                            disabled={currentServings === null || recipe.ingredients.some(item => item.quantity === null)}
                            onClick={() =>
                              startEditing(
                                ingredient,
                                "all",
                              )
                            }
                          >
                            Пересчитать весь рецепт
                          </button>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>

                {isEditing && editing.error ? (
                  <p className={styles.editError}>
                    {editing.error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Вывод этапов приготовления с количествами,
          синхранизированными с текущим состоянием ингредиентов  */}
      <section>
        <h2>Приготовление</h2>

        {recipe.steps.length === 0 && <p>Шагов пока нет.</p>}
        <ol className={styles.recipeSteps}>
          {recipe.steps.map((step) => (
            <li key={step.id}>
              <p>{step.description}</p>
              {step.durationMinutes != null && <p>Время: {step.durationMinutes} мин.</p>}
              <RecipeImage image={step.image} file={step.imageFile} alt={step.imageAlt || `Фото шага ${step.position}`} step />

              {step.ingredients &&
              step.ingredients.length > 0 ? (
                <ul className={styles.stepIngredients}>
                  {step.ingredients.map((usage) => {
                    // Нахождение основного ингредиента, на который ссылается текущий этап
                    const recipeIngredient =
                      recipe.ingredients.find(
                        (ingredient) =>
                          ingredient.id ===
                          usage.recipeIngredientId,
                      );

                    if (!recipeIngredient) {
                      return null;
                    }

                    const total = quantities[recipeIngredient.id] ?? recipeIngredient.quantity;
                    const stepQuantity = total ? getStepQuantity(total, usage.fraction) : null;

                    return (
                      <li key={usage.recipeIngredientId}>
                        {getIngredientName(
                          recipeIngredient,
                        )}

                        {stepQuantity ? ` — ${formatQuantity(stepQuantity)}` : ""}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {!!step.outputUsages?.length && <ul className={styles.stepIngredients}>
                {step.outputUsages.map(usage=>{
                  const q=usage.quantity;
                  let amount="";
                  if(q.type==="fraction")amount=`${new Intl.NumberFormat("ru-RU",{maximumFractionDigits:4}).format(q.fraction*100)}%`;
                  else if(q.type==="remaining")amount="весь остаток";
                  else if(q.type!=="unspecified") {
                    const scaled=scaleQuantity(q,outputFactor);
                    amount=scaled.type==="qualitative"?formatQuantity(scaled):scaled.type==="exact"?`${formatOutputNumber(scaled.amount)} ${unitLabels[scaled.unit]}`:`${formatOutputNumber(scaled.min)}–${formatOutputNumber(scaled.max)} ${unitLabels[scaled.unit]}`;
                  }
                  return <li key={usage.outputId}>{outputNames.get(usage.outputId)??"Заготовка"}{amount?` · ${amount}`:""} <small>(заготовка)</small></li>;
                })}
              </ul>}
              {!!step.outputs?.length && <div><strong>Полученные заготовки</strong><ul className={styles.stepIngredients}>{step.outputs.map(output=><li key={output.id}>{output.name}</li>)}</ul></div>}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
