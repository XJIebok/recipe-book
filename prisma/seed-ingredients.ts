import { ingredients, type Ingredient } from "../app/data/ingredients";
import { prisma } from "../app/lib/prisma";

// Проверяем весь справочник до записи в БД и располагаем родителей
// перед дочерними ингредиентами, чтобы соблюсти внешний ключ.
export function orderIngredients(items: readonly Ingredient[]): Ingredient[] {
  const byId = new Map<string, Ingredient>();
  const names = new Set<string>();
  for (const item of items) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || item.id.length > 100) {
      throw new Error(`Некорректный ID ингредиента: ${item.id}`);
    }
    if (byId.has(item.id)) {
      throw new Error(`Повторяющийся ID ингредиента: ${item.id}`);
    }
    const name = item.name.trim().toLowerCase();
    if (!name || item.name.length > 150 || names.has(name)) {
      throw new Error(`Некорректное или повторяющееся название: ${item.name}`);
    }
    names.add(name);
    byId.set(item.id, item);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const ordered: Ingredient[] = [];

  function visit(id: string): void {
    if (visiting.has(id)) {
      throw new Error(`Циклическая связь ингредиентов: ${id}`);
    }
    if (visited.has(id)) return;
    const item = byId.get(id);
    if (!item) throw new Error(`Неизвестный родительский ингредиент: ${id}`);

    visiting.add(id);
    if (item.parentId !== undefined) visit(item.parentId);
    visiting.delete(id);
    visited.add(id);
    ordered.push(item);
  }

  for (const item of items) visit(item.id);
  return ordered;
}

// Отдельное заполнение справочника без изменения рецептов и избранного.
// Повторный запуск обновляет те же ID, а не создаёт дубликаты.
export async function seedIngredients(): Promise<number> {
  const ordered = orderIngredients(ingredients);

  await prisma.$transaction(async (tx) => {
    for (const item of ordered) {
      const data = { name: item.name, parentId: item.parentId ?? null };
      await tx.ingredient.upsert({
        where: { id: item.id },
        update: data,
        create: { id: item.id, ...data },
      });
    }
  }, { timeout: 60_000 });

  return ordered.length;
}
