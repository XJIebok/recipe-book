import { describe, expect, test } from "vitest";
import { normalizeEmail, validateRegistration } from "@/app/lib/validation";

const valid = {
  name: "Тестовый пользователь",
  email: " Student@Example.TEST ",
  password: "StudyPass_2026!",
  confirmPassword: "StudyPass_2026!",
};

describe("normalizeEmail", () => {
  test("удаляет внешние пробелы", () => {
    expect(normalizeEmail(" student@example.test ")).toBe("student@example.test");
  });
  test("приводит email к нижнему регистру", () => {
    expect(normalizeEmail("Student@Example.TEST")).toBe("student@example.test");
  });
});

describe("validateRegistration", () => {
  test("принимает корректные данные и нормализует email и имя", () => {
    const result = validateRegistration({ ...valid, name: "  Тест  " });
    expect(result.success).toBe(true);
    if (!result.success) throw result.error;
    expect(result.data.email).toBe("student@example.test");
    expect(result.data.name).toBe("Тест");
  });
  test("отклоняет короткий пароль", () => {
    const result = validateRegistration({ ...valid, password: "short", confirmPassword: "short" });
    expect(result.success).toBe(false);
    if (result.success) throw new Error("Ожидалась ошибка валидации");
    expect(result.error.issues.some(issue => issue.path[0] === "password")).toBe(true);
  });
  test("отклоняет несовпадающее подтверждение", () => {
    const result = validateRegistration({ ...valid, confirmPassword: "Different_2026!" });
    expect(result.success).toBe(false);
    if (result.success) throw new Error("Ожидалась ошибка валидации");
    expect(result.error.issues.some(issue => issue.path[0] === "confirmPassword")).toBe(true);
  });
  test("отклоняет некорректный email", () => {
    expect(validateRegistration({ ...valid, email: "not-an-email" }).success).toBe(false);
  });
  test("отклоняет отсутствующие поля", () => {
    expect(validateRegistration({}).success).toBe(false);
  });
});
