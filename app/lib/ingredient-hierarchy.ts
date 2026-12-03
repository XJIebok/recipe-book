import type { IngredientOptionDTO } from "../types/recipes";

type HierarchyNode = Pick<IngredientOptionDTO, "id" | "parentId">;

export function buildChildrenIndex(nodes: readonly HierarchyNode[]) {
  const index = new Map<string, string[]>();
  for (const { id, parentId } of nodes) {
    if (parentId === null) continue;
    const children = index.get(parentId) ?? [];
    children.push(id);
    index.set(parentId, children);
  }
  return index;
}

// Включаем сам ингредиент и всех потомков, но не предков и не соседей.
export function collectDescendantIds(id: string, index: ReadonlyMap<string, readonly string[]>): string[] {
  const visited = new Set<string>();
  const pending = [id];
  while (pending.length > 0) {
    const current = pending.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const child of index.get(current) ?? []) pending.push(child);
  }
  return [...visited];
}

// Порядок для интерфейса: родители перед потомками, соседи по алфавиту.
// Защита от циклов и обработка оставшихся узлов, если данные повреждены.
export function flattenIngredientTree(nodes: readonly IngredientOptionDTO[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const sorted = [...nodes].sort((a, b) => a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id));
  const index = buildChildrenIndex(sorted);
  const visited = new Set<string>();
  const rows: { ingredient: IngredientOptionDTO; depth: number; ancestors: string[]; hasChildren: boolean }[] = [];
  function walk(root: IngredientOptionDTO) {
    const stack = [{ ingredient: root, depth: 0, ancestors: [] as string[] }];
    while (stack.length) {
      const item = stack.pop()!;
      if (visited.has(item.ingredient.id)) continue;
      visited.add(item.ingredient.id);
      const children = index.get(item.ingredient.id) ?? [];
      rows.push({ ...item, hasChildren: children.length > 0 });
      for (const id of [...children].reverse()) {
        const ingredient = byId.get(id);
        if (ingredient) stack.push({ ingredient, depth: item.depth + 1, ancestors: [...item.ancestors, item.ingredient.name] });
      }
    }
  }
  for (const node of sorted) {
    if (node.parentId === null || !byId.has(node.parentId)) walk(node);
  }
  for (const node of sorted) walk(node);
  return rows;
}
