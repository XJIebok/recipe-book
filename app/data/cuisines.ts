// Фиксированный перечень категорий кухни.
// Идентификаторы соответствуют enum Cuisine в Prisma.

export const CUISINES = [
  "ITALIAN",
  "RUSSIAN",
  "HOME_STYLE",
  "FRENCH",
  "CHINESE",
  "JAPANESE",
  "KOREAN",
  "INDIAN",
  "GEORGIAN",
  "ARMENIAN",
  "UZBEK",
  "MEXICAN",
  "AMERICAN",
  "GREEK",
  "TURKISH",
  "SPANISH",
  "GERMAN",
  "THAI",
  "VIETNAMESE",
] as const;

export type CuisineCode = (typeof CUISINES)[number];

// Русскоязычные названия категорий.
export const CUISINE_LABELS: Record<CuisineCode, string> = {
  ITALIAN: "Итальянская",
  RUSSIAN: "Русская",
  HOME_STYLE: "Домашняя",
  FRENCH: "Французская",
  CHINESE: "Китайская",
  JAPANESE: "Японская",
  KOREAN: "Корейская",
  INDIAN: "Индийская",
  GEORGIAN: "Грузинская",
  ARMENIAN: "Армянская",
  UZBEK: "Узбекская",
  MEXICAN: "Мексиканская",
  AMERICAN: "Американская",
  GREEK: "Греческая",
  TURKISH: "Турецкая",
  SPANISH: "Испанская",
  GERMAN: "Немецкая",
  THAI: "Тайская",
  VIETNAMESE: "Вьетнамская",
};