import "dotenv/config";
import { prisma } from "../app/lib/prisma";
import { seedIngredients } from "../prisma/seed-ingredients";

async function main() {
  const processed = await seedIngredients();
  const [total, children] = await prisma.$transaction([
    prisma.ingredient.count(),
    prisma.ingredient.count({ where: { parentId: { not: null } } }),
  ]);
  console.table({
    processed,
    total,
    roots: total - children,
    children,
  });
}

main()
  .catch((error: unknown) => {
    console.error("Ошибка заполнения справочника:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
