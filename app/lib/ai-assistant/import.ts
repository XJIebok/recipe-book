import { recipeImportSchema } from "../recipe-import/validation";
import { recipeInputToDraft } from "../recipe-editor/converters";
import { newDraftRecord } from "../recipe-editor/draft";
import { publicationReport } from "../recipe-editor/publication-validation";
import type { RecipeDraft, DraftRecord, EditorMode } from "../../types/recipe-draft";
import type { AiDictionaries } from "./types";
import { decodeAiResponse, type AiClarification } from "./response-reader";

export type AiImportResult =
  | {kind:"invalid";issues:string[]}
  | {kind:"clarification";data:AiClarification}
  | {kind:"ready";draft:RecipeDraft;warnings:string[]};

export function inspectAiImport(text:string,dictionaries:AiDictionaries):AiImportResult {
  const decoded=decodeAiResponse(text);
  if(decoded.kind!=="recipe")return decoded;
  const parsed=recipeImportSchema.safeParse(decoded.data);
  if(!parsed.success)return {kind:"invalid",issues:parsed.error.issues.map(issue=>{
    const path=issue.path.map(String).join(".")||"Рецепт";
    // Zod использует индексы с нуля; сохраняем точный путь для исправления JSON.
    return `${path}: ${issue.code==="invalid_union"?"Проверьте тип, обязательные поля и допустимые значения.":issue.message}`;
  })};
  const recipe=parsed.data;
  const issues:string[]=[];
  const products=new Set(dictionaries.ingredients.map(i=>i.id));
  const units=new Map(dictionaries.units.map(u=>[u.code,u.kind]));
  if(recipe.cuisine && !dictionaries.cuisines.includes(recipe.cuisine))issues.push(`cuisine: кухня ${recipe.cuisine} недоступна.`);
  function checkUnit(q:{type:string;unit?:string;value?:string},path:string){
    if(q.type==="exact"||q.type==="range"){
      if(!q.unit||units.get(q.unit)!=="NUMERIC")issues.push(`${path}.unit: числовая единица «${q.unit??""}» отсутствует в актуальном справочнике.`);
    }else if(q.type==="qualitative"&&(!q.value||units.get(q.value)!=="QUALITATIVE"))issues.push(`${path}.value: качественная единица «${q.value??""}» отсутствует в актуальном справочнике.`);
  }
  function checkMedia(value:string|null|undefined,path:string){
    if(value!=null)issues.push(`${path}: импорт ИИ не принимает медиа. Укажите null или удалите поле; фото и видео можно добавить в редакторе.`);
  }
  checkMedia(recipe.image,"image");checkMedia(recipe.imageAlt,"imageAlt");checkMedia(recipe.videoUrl,"videoUrl");
  recipe.ingredients.forEach((item,index)=>{
    if(!products.has(item.ingredientId))issues.push(`ingredients.${index}.ingredientId: ингредиент «${item.ingredientId}» отсутствует в актуальном справочнике.`);
    if(item.ingredientName!==undefined)issues.push(`ingredients.${index}.ingredientName: новые продукты через импорт не создаются. Удалите поле.`);
    checkUnit(item.quantity,`ingredients.${index}.quantity`);
  });
  recipe.steps.forEach((step,index)=>{
    checkMedia(step.image,`steps.${index}.image`);checkMedia(step.imageAlt,`steps.${index}.imageAlt`);
    (step.outputUsages??[]).forEach((usage,i)=>checkUnit(usage.quantity,`steps.${index}.outputUsages.${i}.quantity`));
  });
  if(issues.length)return {kind:"invalid",issues};
  let n=0;
  const draft=recipeInputToDraft(recipe,()=>`step-${++n}`);
  const report=publicationReport(draft,dictionaries.ingredients,dictionaries.units);
  const errors=report.filter(i=>i.level==="error").map(i=>`${i.title}: ${i.message}`);
  if(errors.length)return {kind:"invalid",issues:errors};
  return {kind:"ready",draft,warnings:report.filter(i=>i.level==="warning").map(i=>`${i.title}: ${i.message}`)};
}

// Только новая запись, без targetSlug. Не изменяет исходные данные и существующие черновики.
export function importedDraftRecord(draft:RecipeDraft,ownerId:string,id:string,now:number,mode:EditorMode):DraftRecord {
  return {...newDraftRecord(ownerId,id,now,mode),draft};
}
