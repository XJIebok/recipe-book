import type { DraftStepUsage } from "../../types/recipe-draft";

// Пустое поле не равно нулю; экспонента и незаконченная дробь не допустимы.
export function draftNumber(raw: string): number {
  const text = raw.trim();
  return /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(",", ".")) : NaN;
}

// Храним незавершённый ввод процентов без потерь. В API остаётся только fraction.
export function draftUsageFraction(usage: DraftStepUsage): number | null {
  if (!usage.fraction.trim()) return null;
  const n = draftNumber(usage.fraction);
  if (usage.fractionFormat !== "percent") return n;
  const decimals = usage.fraction.trim().split(/[.,]/)[1]?.replace(/0+$/, "") ?? "";
  if (!Number.isFinite(n) || decimals.length > 4) return NaN;
  return Number((n / 100).toFixed(6));
}

// Для старых черновиков и импортированного JSON, где хранится десятичная доля.
export function usagePercentText(usage: DraftStepUsage): string {
  if (usage.fractionFormat === "percent" || !usage.fraction.trim()) return usage.fraction;
  const value = draftNumber(usage.fraction);
  if (!Number.isFinite(value)) return usage.fraction;
  const percent = value * 100;
  // Не округляем некорректные старые данные до допустимого значения.
  return Math.abs(value - Math.round(value * 1e6) / 1e6) < 1e-10
    ? String(Number(percent.toFixed(4))) : String(percent);
}

// Явно округляем до точности PostgreSQL DECIMAL(8,6).
// Возвращаем процент для редактора, не абсолютное количество.
export function amountToPercent(rawAmount: string, rawTotal: string): string | null {
  const amount = draftNumber(rawAmount);
  const total = draftNumber(rawTotal);
  if (!Number.isFinite(amount) || !Number.isFinite(total) || amount <= 0 || total <= 0 || amount > total) return null;
  const millionths = Math.round(amount / total * 1e6);
  if (millionths < 1 || millionths > 1e6) return null;
  return String(Number((millionths / 1e4).toFixed(4)));
}
