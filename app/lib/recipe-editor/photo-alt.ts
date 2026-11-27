// Формируем alt по текущему названию и порядку, а не по сохранённому тексту.
export function recipePhotoAlt(title: string, stepNumber?: number): string {
  const name = title.trim() || "Рецепт без названия";
  return `Фото: ${name}${stepNumber === undefined ? "" : `, шаг ${stepNumber}`}`;
}
