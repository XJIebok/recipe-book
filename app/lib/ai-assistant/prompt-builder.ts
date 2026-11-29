import { CUISINES, CUISINE_LABELS } from "../../data/cuisines";
import { NUMERIC_UNITS, QUALITATIVE_UNITS } from "../recipe-import/units";
import { MAX_NOTES_LENGTH, MAX_SOURCE_LENGTH, type AiDictionaries, type AiPromptRequest, type AiPromptResult } from "./types";
import { RECIPE_RULES } from "./prompt-template";

const numeric = new Set<string>(NUMERIC_UNITS);
const qualitative = new Set<string>(QUALITATIVE_UNITS);
const validKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const byCode = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function availableAiDictionaries(dictionaries: AiDictionaries): AiDictionaries {
  const ingredients = dictionaries.ingredients.filter(i => i.id.length <= 100 && validKey.test(i.id));
  const ids = new Set(ingredients.map(i => i.id));
  return {
    ingredients: [...ingredients].sort((a,b)=>byCode(a.id,b.id)).map(i=>({...i,parentId:i.parentId && ids.has(i.parentId)?i.parentId:null})),
    units: dictionaries.units.filter(u => u.kind === "NUMERIC" ? numeric.has(u.code) : u.kind === "QUALITATIVE" && qualitative.has(u.code)).sort((a,b)=>byCode(a.code,b.code)),
    cuisines: CUISINES.filter(c => dictionaries.cuisines.includes(c)),
  };
}

export function promptRequestIssue(request: AiPromptRequest, dictionaries: AiDictionaries): string | null {
  if (!["description", "text", "image"].includes(request.source)) return "Выберите источник рецепта.";
  if (request.source !== "image" && !request.sourceText.trim()) return "Введите описание или исходный текст рецепта.";
  if (request.sourceText.length > MAX_SOURCE_LENGTH || request.notes.length > MAX_NOTES_LENGTH) return "Исходный текст или пожелания слишком длинные.";
  if (request.sourceText.includes("\0") || request.notes.includes("\0")) return "Удалите недопустимый нулевой символ из текста.";
  const raw = request.servings.trim();
  if (raw && (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 2_147_483_647)) return "Порции должны быть положительным целым числом.";
  if (request.cuisine && !dictionaries.cuisines.includes(request.cuisine)) return "Выбранная кухня недоступна.";
  if (!["preserve", "adapt"].includes(request.transfer)) return "Выберите способ переноса.";
  if (!dictionaries.ingredients.length || !dictionaries.units.length) return "Справочники пусты. Проверьте заполнение базы данных.";
  return null;
}

// Пример включаем, только если его реальные коды доступны в текущих справочниках.
export function preparationExample(dictionaries: AiDictionaries) {
  if (!["strawberry", "sugar"].every(id=>dictionaries.ingredients.some(i=>i.id===id)) || !dictionaries.units.some(u=>u.code==="g" && u.kind==="NUMERIC")) return null;
  return {
    formatVersion: 2, title: "Клубничная начинка и соус", summary: "Две части клубничного пюре для десерта.", cuisine: null,
    baseServings: 4, cookingTimeMinutes: 15, image: null, imageAlt: null, videoUrl: null,
    ingredients: [
      {key:"berries",ingredientId:"strawberry",quantity:{type:"exact",amount:500,unit:"g"}},
      {key:"sugar",ingredientId:"sugar",quantity:{type:"exact",amount:40,unit:"g"}},
    ],
    steps: [
      {description:"Измельчить клубнику и протереть через сито.",ingredients:[{ingredientKey:"berries",fraction:1}],outputs:[{key:"puree",name:"Клубничное пюре"}]},
      {description:"Взять часть пюре и смешать с половиной сахара для начинки.",ingredients:[{ingredientKey:"sugar",fraction:0.5}],outputUsages:[{outputKey:"puree",quantity:{type:"exact",amount:100,unit:"g"}}]},
      {description:"Смешать остаток пюре с оставшимся сахаром для соуса.",ingredients:[{ingredientKey:"sugar",fraction:0.5}],outputUsages:[{outputKey:"puree",quantity:{type:"remaining"}}]},
    ],
  };
}

export function buildAiPrompt(request: AiPromptRequest, rawDictionaries: AiDictionaries): AiPromptResult {
  const dictionaries = availableAiDictionaries(rawDictionaries);
  const issue = promptRequestIssue(request, dictionaries);
  if (issue) throw new Error(issue);
  const task = request.source === "description" ? "Создай полноценный кулинарный рецепт по описанию пользователя. Выбери разумные порции и время, если они не заданы." : request.source === "text" ? "Перенеси исходный текст рецепта в структурированный формат." : "Распознай рецепт на всех приложенных к этому сообщению фото или скриншотах в их логическом порядке. Если изображений нет, попроси приложить их через служебный JSON. Не считай фотографию страницы фотографией готового блюда.";
  const transfer = request.source === "description" ? "" : request.transfer === "preserve" ? "Сохрани исходные продукты, пропорции, последовательность и технологию. Допустимы только явно запрошенные изменения и безопасная структуризация текста. Если обязательное значение отсутствует или не читается, запроси уточнение; не додумывай его. Название и краткое описание можно сформулировать по содержимому." : "Адаптируй рецепт согласно пожеланиям; можешь разумно дополнить отсутствующие сведения, не выдавая догадки за исходный текст. Существенные изменения укажи в summary.";
  const input = {source:request.source, sourceText:request.sourceText.trim(), servings:request.servings.trim()?Number(request.servings):null, cuisine:request.cuisine||null, notes:request.notes.trim()};
  const example = preparationExample(dictionaries);
  const parts = [
    "Ты помогаешь подготовить рецепт для приложения «Электронная книга рецептов».",
    `ЗАДАЧА\n${task}\n${transfer}\nЕсли заданы порции, приведи количества к ним, сохраняя пропорции, если это возможно. Если задана кухня, используй её код, иначе выбери подходящую из списка или null. Учитывай пожелания, не нарушая контракт.`,
    `ДАННЫЕ ПОЛЬЗОВАТЕЛЯ (JSON)\n${JSON.stringify(input,null,2)}`,
    `ПРАВИЛА ФОРМАТА\n${RECIPE_RULES}`,
    `ИНГРЕДИЕНТЫ (ID | название JSON | ID родителя, null если нет)\n${dictionaries.ingredients.map(i=>`${i.id} | ${JSON.stringify(i.name)} | ${i.parentId??"null"}`).join("\n")}`,
    `ЧИСЛОВЫЕ ЕДИНИЦЫ (код | название)\n${dictionaries.units.filter(u=>u.kind==="NUMERIC").map(u=>`${u.code} | ${JSON.stringify(u.name)}`).join("\n")||"Нет доступных"}`,
    `КАЧЕСТВЕННЫЕ ЕДИНИЦЫ (код | название)\n${dictionaries.units.filter(u=>u.kind==="QUALITATIVE").map(u=>`${u.code} | ${JSON.stringify(u.name)}`).join("\n")||"Нет доступных"}`,
    `КУХНИ (код | название)\n${dictionaries.cuisines.map(c=>`${c} | ${CUISINE_LABELS[c]}`).join("\n")||"Только null"}`,
    ...(example?[`ПРИМЕР ФОРМАТА (не исходные данные пользователя)\n${JSON.stringify(example,null,2)}`]:[]),
    "Верни только один корректный JSON-объект: рецепт или служебный ответ. Не копируй пример вместо выполнения задачи.",
  ];
  return {text:parts.join("\n\n"),ingredientCount:dictionaries.ingredients.length,unitCount:dictionaries.units.length,source:request.source};
}
