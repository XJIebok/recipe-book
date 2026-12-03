"use client";

import { useId, useMemo, useState } from "react";
import { flattenIngredientTree } from "../../lib/ingredient-hierarchy";
import type { IngredientOptionDTO } from "../../types/recipes";
import styles from "./IngredientPicker.module.css";

type Props = {
  options: IngredientOptionDTO[];
  value: string[];
  onChange: (value: string[]) => void;
  maxSelected: number;
};

function useIngredientSearch(options: IngredientOptionDTO[]) {
  const [query, setQuery] = useState("");
  const rows = useMemo(() => flattenIngredientTree(options), [options]);
  const normalized = query.trim().toLocaleLowerCase("ru");
  const visible = rows.filter(({ ingredient }) => ingredient.name.toLocaleLowerCase("ru").includes(normalized));
  return { query, setQuery, normalized, visible };
}

export default function IngredientPicker({ options, value, onChange, maxSelected }: Props) {
  const searchId = useId();
  const hintId = useId();
  const { query, setQuery, normalized, visible } = useIngredientSearch(options);
  const names = useMemo(() => new Map(options.map((item) => [item.id, item.name])), [options]);
  const selected = new Set(value);

  function toggle(id: string) {
    if (selected.has(id)) onChange(value.filter((item) => item !== id));
    else if (value.length < maxSelected) onChange([...value, id]);
  }

  return (
    <fieldset className={styles.picker}>
      <legend>Ингредиенты</legend>
      <p id={hintId} className={styles.hint}>Нужны все выбранные продукты. Для общей категории учитываются её разновидности.</p>
      <div className={styles.selected}>
        {value.map((id) => (
          <button key={id} type="button" className={styles.chip} aria-label={`Убрать ${names.get(id) ?? id}`}
            onClick={(event) => {
              // Переносим фокус до удаления выбранной метки.
              if (document.activeElement === event.currentTarget) document.getElementById(searchId)?.focus();
              toggle(id);
            }}>
            {names.get(id) ?? id} <span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
      <label htmlFor={searchId}>Найти ингредиент</label>
      <input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }}
        placeholder="Например, курица" aria-describedby={hintId} />
      <p className={styles.hint} role="status">Выбрано: {value.length} из {maxSelected}. В списке: {visible.length}.</p>
      {value.length >= maxSelected ? <p className={styles.hint}>Уберите один ингредиент, чтобы добавить другой.</p> : null}
      {visible.length ? (
        <div className={styles.list}>
          {visible.map(({ ingredient, depth, ancestors, hasChildren }) => (
            <label key={ingredient.id} className={styles.option}
              style={{ paddingInlineStart: `${0.5 + Math.min(normalized ? 0 : depth, 4) * 0.65}rem` }}>
              <input type="checkbox" checked={selected.has(ingredient.id)}
                disabled={!selected.has(ingredient.id) && value.length >= maxSelected}
                onChange={() => toggle(ingredient.id)} />
              <span className={styles.optionText}>
                {ingredient.name}
                {hasChildren ? <small>Включая разновидности</small> : null}
                {normalized && ancestors.length ? <small>{ancestors.join(" › ")}</small> : null}
              </span>
            </label>
          ))}
        </div>
      ) : <p className={styles.hint}>{options.length ? "Ингредиенты не найдены." : "Справочник пока пуст."}</p>}
    </fieldset>
  );
}

// Редактор выбирает ровно один ID, без поискового расширения по потомкам.
export function SingleIngredientPicker({ options, value, onSelect }: {
  options: IngredientOptionDTO[]; value: string; onSelect: (id: string) => void;
}) {
  const searchId = useId();
  const { query, setQuery, normalized, visible } = useIngredientSearch(options);
  return (
    <fieldset className={styles.picker}>
      <legend>Выбор продукта</legend>
      <label htmlFor={searchId}>Найти ингредиент</label>
      <input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder="Например, курица" onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }} />
      <p className={styles.hint} role="status">Найдено: {visible.length}. Выбирается только указанный продукт.</p>
      {visible.length ? <div className={styles.list}>
        {visible.map(({ ingredient, depth, ancestors }) => (
          <button type="button" key={ingredient.id} className={styles.singleOption} aria-pressed={value === ingredient.id}
            style={{ paddingInlineStart: `${0.5 + Math.min(normalized ? 0 : depth, 4) * 0.65}rem` }}
            onClick={() => onSelect(ingredient.id)}>
            <span className={styles.optionText}>{ingredient.name}
              {normalized && ancestors.length ? <small>{ancestors.join(" › ")}</small> : null}
            </span>
          </button>
        ))}
      </div> : <p className={styles.hint}>{options.length ? "Ингредиенты не найдены." : "Справочник пока пуст."}</p>}
    </fieldset>
  );
}
