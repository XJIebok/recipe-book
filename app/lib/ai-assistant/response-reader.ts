// Внешний ответ не является доверенным входом. Разбираем ровно один JSON.
export const MAX_AI_RESPONSE_BYTES = 256 * 1024;
export type AiClarification = {missingIngredients: {name:string;reason:string}[];questions:string[]};
export type AiDecodedResponse =
  | {kind:"invalid";issues:string[]}
  | {kind:"clarification";data:AiClarification}
  | {kind:"recipe";data:unknown};

export function responseSizeIssue(text:string): string|null {
  return text.length > MAX_AI_RESPONSE_BYTES || new TextEncoder().encode(text).length > MAX_AI_RESPONSE_BYTES
    ? "Ответ превышает 256 КиБ (UTF-8). Сократите JSON." : null;
}
function isObject(value:unknown): value is Record<string,unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isText(value:unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !value.includes("\0");
}
export function decodeAiResponse(text:string): AiDecodedResponse {
  const invalid=(message:string):AiDecodedResponse=>({kind:"invalid",issues:[message]});
  const sizeIssue=responseSizeIssue(text);
  if(sizeIssue)return invalid(sizeIssue);
  let json=text.trim();
  if(!json)return invalid("Вставьте ответ нейросети или выберите файл.");
  // Допускаем один внешний Markdown-блок, но не извлекаем произвольные фрагменты из текста.
  const fenced=/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/i.exec(json);
  if(fenced)json=fenced[1].trim();
  let raw:unknown;
  try{raw=JSON.parse(json);}catch{return invalid("Некорректный JSON. Нужен один полный объект без пояснений до или после него. Проверьте, не обрезан ли ответ.");}
  if(!isObject(raw))return invalid("Ответ должен быть одним JSON-объектом, а не массивом или строкой.");
  if("missingIngredients" in raw || "questions" in raw){
    if(Object.keys(raw).some(k=>k!=="missingIngredients"&&k!=="questions"))return invalid("Служебный ответ нельзя смешивать с полями рецепта.");
    const {missingIngredients,questions}=raw;
    if(!Array.isArray(missingIngredients)||!Array.isArray(questions)||(!missingIngredients.length&&!questions.length))return invalid("Служебный ответ должен содержать оба массива: missingIngredients и questions. Хотя бы один должен быть непустым.");
    const missing:AiClarification["missingIngredients"]=[];
    for(const item of missingIngredients){
      if(!isObject(item)||Object.keys(item).some(k=>k!=="name"&&k!=="reason")||!isText(item.name)||!isText(item.reason))return invalid("Каждый отсутствующий ингредиент должен содержать непустые name и reason.");
      missing.push({name:item.name.trim(),reason:item.reason.trim()});
    }
    const cleanQuestions:string[]=[];
    for(const question of questions){if(!isText(question))return invalid("Каждый элемент questions должен быть непустой строкой.");cleanQuestions.push(question.trim());}
    return {kind:"clarification",data:{missingIngredients:missing,questions:cleanQuestions}};
  }
  return {kind:"recipe",data:raw};
}

export async function readAiResponseFile(file:Blob):Promise<string>{
  if(file.size>MAX_AI_RESPONSE_BYTES)throw new Error("Файл превышает 256 КиБ.");
  try{return new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());}
  catch{throw new Error("Не удалось прочитать файл. Сохраните JSON или TXT в кодировке UTF-8.");}
}
