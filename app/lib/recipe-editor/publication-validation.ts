import type { DraftMedia, RecipeDraft, EditorSection } from "../../types/recipe-draft";
import type { IngredientOptionDTO, MeasurementUnitOptionDTO } from "../../types/recipes";
import { recipeImportSchema, validatePublicMedia } from "../recipe-import/validation";
import { ZodError } from "zod";
import { draftInputCandidate } from "./converters";
import { editorUnitOptions, ingredientIssues } from "./ingredients";
import { fractionTotals, stepIssues } from "./steps";
import { preparationIssues } from "./preparation-validation";
import { draftNumber } from "./step-fractions";
import { draftPhotoBytes } from "./photos";
import { MAX_DRAFT_PHOTO_BYTES, photoFileIssue } from "./photo-policy";

export type PublicationIssue = { level: "error" | "warning" | "info"; section: EditorSection; target: string; title: string; message: string };
// Путь той же длины и формы, что и реальный SHA-256 WebP. Только для проверки, никогда не отправляется.
const placeholder = `/api/recipe-images/${"0".repeat(64)}.webp`;
export function publicationValidationDraft(draft: RecipeDraft): RecipeDraft {
  const media = <T extends DraftMedia>(m: T): T => m.imageFile ? {...m, image: placeholder, imageFile: null} : m;
  return {...media(draft), steps: draft.steps.map(media)};
}
export const MAX_PUBLICATION_JSON_BYTES = 256 * 1024;
const fieldLabels: Record<string,string> = { title: "Название рецепта", summary: "Описание", cuisine: "Кухня", baseServings: "Порции", cookingTimeMinutes: "Время приготовления", videoUrl: "Видео", image: "Фотография", imageAlt: "Фотография" };
export function publicationReport(draft: RecipeDraft, ingredients: readonly IngredientOptionDTO[], units: readonly MeasurementUnitOptionDTO[]): PublicationIssue[] {
  const result: PublicationIssue[] = [];
  const names = new Map(ingredients.map(i => [i.id, i.name]));
  const name = (i: number) => names.get(draft.ingredients[i]?.ingredientId ?? "") ?? `Ингредиент ${i+1}`;
  function add(level: PublicationIssue["level"], section: EditorSection, target: string, title: string, message: string) {
    if (!result.some(i => i.level === level && i.target === target && i.message === message)) result.push({level, section, target, title, message});
  }
  function schemaIssue(path: readonly PropertyKey[], message: string) {
    const [group, index, field, usageIndex] = path;
    if (group === "ingredients") {
      const item = typeof index === "number" ? draft.ingredients[index] : undefined;
      if (!item) { add("error", "ingredients", "editor-add-ingredient", "Состав", "Добавьте хотя бы один ингредиент или проверьте размер состава."); return; }
      const target = `ingredient-${item.key}-${field === "ingredientId" ? "product" : field === "quantity" ? usageIndex === "unit" ? "unit" : item.quantity.type === "qualitative" ? "value" : item.quantity.type === "range" ? (usageIndex === "max" ? "max" : "min") : "amount" : "product"}`;
      add("error", "ingredients", target, name(index as number), field === "quantity" ? "Проверьте количество и единицу измерения." : field === "ingredientId" ? "Выберите продукт из справочника." : "Проверьте позицию состава: " + message); return;
    }
    if (group === "steps") {
      const step = typeof index === "number" ? draft.steps[index] : undefined;
      if (!step) { add("error", "steps", "editor-add-step", "Приготовление", "Добавьте хотя бы один шаг или проверьте число шагов."); return; }
      if(field === "outputs" || field === "outputUsages") {
        const entry = typeof usageIndex === "number" ? (field === "outputs" ? step.outputs?.[usageIndex] : step.outputUsages?.[usageIndex]) : undefined;
        const target = entry ? "key" in entry ? `output-${step.key}-${entry.key}-name` : `output-usage-${step.key}-${entry.outputKey}-card` : `step-${step.key}-description`;
        add("error","steps",target,`Шаг ${Number(index)+1}`,message);return;
      }
      const usage = typeof usageIndex === "number" ? step.ingredients[usageIndex] : undefined;
      const target = field === "ingredients" && usage ? `usage-${step.key}-${usage.ingredientKey}` : `step-${step.key}-${field === "durationMinutes" ? "duration" : field === "image" || field === "imageAlt" ? "photo" : "description"}`;
      add("error", "steps", target, `Шаг ${Number(index)+1}`, field === "description" ? "Введите описание шага (1–10 000 символов)." : field === "durationMinutes" ? "Укажите целое неотрицательное время или оставьте поле пустым." : field === "ingredients" ? "Проверьте связь и долю ингредиента (больше 0, не больше 100%, до 4 знаков)." : message); return;
    }
    const key = String(group ?? "");
    const ids: Record<string,string> = { title:"editor-title", summary:"editor-summary", cuisine:"editor-cuisine", baseServings:"editor-servings", cookingTimeMinutes:"editor-minutes", videoUrl:"editor-video", image:"editor-main-photo", imageAlt:"editor-main-photo" };
    const messages: Record<string,string> = { title:"Введите название (2–200 символов).", summary:"Введите описание (1–10 000 символов).", baseServings:"Введите положительное целое число порций (до 2 147 483 647).", cookingTimeMinutes:"Введите целое неотрицательное время (до 2 147 483 647).", videoUrl:"Укажите корректный HTTPS-адрес или оставьте поле пустым." };
    add("error", "basic", ids[key] ?? "editor-title", fieldLabels[key] ?? "Данные рецепта", messages[key] ?? message);
  }
  const candidate = draftInputCandidate(publicationValidationDraft(draft));
  const parsed = recipeImportSchema.safeParse(candidate);
  if (!parsed.success) parsed.error.issues.forEach(i => {
    if (i.code === "invalid_union" && i.path[0] === "ingredients" && i.path[2] === "quantity" && typeof i.path[1] === "number") {
      const q = draft.ingredients[i.path[1]]?.quantity;
      const branch = q?.type === "exact" ? 0 : q?.type === "range" ? 1 : 2;
      const nested = i.errors[branch];
      if (nested?.length) { nested.forEach(e => schemaIssue([...i.path,...e.path],e.message)); return; }
    }
    schemaIssue(i.path, i.message);
  });
  else {
    if (new TextEncoder().encode(JSON.stringify(parsed.data)).length > MAX_PUBLICATION_JSON_BYTES) add("error", "preview", "editor-publication", "Размер рецепта", "JSON превышает 256 КиБ. Сократите описание или количество шагов.");
  }
  try { validatePublicMedia(candidate); } catch (e) { if (e instanceof ZodError) e.issues.forEach(i => schemaIssue(i.path, i.message)); else throw e; }
  const editorUnits = editorUnitOptions(units);
  for(const issue of preparationIssues(draft,editorUnits)) {
    if(issue.level==="error") {
      for(let i=result.length-1;i>=0;i--)if(result[i].level==="error"&&result[i].target===issue.target&&result[i].title.startsWith("Шаг "))result.splice(i,1);
    }
    add(issue.level,"steps",issue.target,issue.title,issue.message);
  }
  // Точные подсказки справочника (сервер повторно проверяет актуальность).
  for (const [key, messages] of ingredientIssues(draft.ingredients, ingredients, editorUnits)) {
    const i = draft.ingredients.findIndex(item => item.key === key);
    for (const message of messages) {
      const q = draft.ingredients[i]?.quantity;
      const target = `ingredient-${key}-${message.includes("справочник") ? message.includes("единица") ? q?.type === "qualitative" ? "value" : "unit" : "product" : q?.type === "range" ? "min" : q?.type === "qualitative" ? "value" : "amount"}`;
      if (!result.some(issue => issue.level === "error" && issue.target === target)) add("error", "ingredients", target, name(i), message);
    }
  }
  const checkPhoto = (m: DraftMedia, section: EditorSection, target: string, title: string) => {
    if (m.imageFile) { const issue = photoFileIssue(m.imageFile); if (issue) add("error", section, target, title, issue); }
  };
  checkPhoto(draft, "basic", "editor-main-photo", "Фото блюда");
  draft.steps.forEach((s,i) => checkPhoto(s,"steps",`step-${s.key}-photo`,`Фото шага ${i+1}`));
  if (draftPhotoBytes(draft) > MAX_DRAFT_PHOTO_BYTES) add("error","basic","editor-main-photo","Фотографии","Общий размер фотографий превышает 64 МБ. Удалите или замените часть фотографий.");
  // Даже если Zod не дошёл до superRefine из-за других ошибок,
  // показываем независимые ошибки уже существующей проверки шагов.
  for (const [key, messages] of stepIssues(draft)) {
    const index = draft.steps.findIndex(s => s.key === key);
    for (const message of messages) {
      const target = `step-${key}-${message.includes("Время") ? "duration" : "description"}`;
      if (!result.some(i => i.level === "error" && (i.target.startsWith(`step-${key}-`) || i.target.startsWith(`usage-${key}-`)))) add("error","steps",target,`Шаг ${index+1}`,message);
    }
  }
  const totals = fractionTotals(draft);
  const used = new Set(draft.steps.flatMap(s => s.ingredients.map(u => u.ingredientKey)));
  draft.ingredients.forEach((item,i) => {
    const total = totals.get(item.key) ?? 0;
    if (total > 1e6) add("warning","steps",`usage-${draft.steps.find(s => s.ingredients.some(u => u.ingredientKey === item.key))?.key}-${item.key}`,name(i),`Сумма долей: ${total/10000}%. Проверьте повторное использование.`);
    if (names.has(item.ingredientId) && !used.has(item.key)) add("warning","ingredients",`ingredient-${item.key}-product`,name(i),"Не используется ни на одном шаге.");
  });
  const duration = draftNumber(draft.cookingTimeMinutes);
  const sum = draft.steps.reduce((n,s) => { const d = draftNumber(s.durationMinutes); return n + (Number.isFinite(d) ? d : 0); },0);
  if (Number.isFinite(duration) && sum > duration) add("warning","basic","editor-minutes","Время","Сумма времени шагов больше общего времени. Возможно, действия выполняются параллельно.");
  if (!draft.cuisine) add("info","basic","editor-cuisine","Кухня","Можно указать кухню для поиска по каталогу.");
  if (!draft.image && !draft.imageFile) add("info","basic","editor-main-photo","Фото блюда","Рекомендуем добавить фотографию готового блюда.");
  if (draft.steps.length && draft.steps.every(s => !s.image && !s.imageFile)) add("info","steps",`step-${draft.steps[0].key}-photo`,"Фото приготовления","При желании добавьте фотографии шагов.");
  return result;
}
