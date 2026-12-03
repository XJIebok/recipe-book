import type { RecipeDraft } from "../../types/recipe-draft";
import { outputSchema, outputUsageSchema } from "../recipe-import/validation";
import { outputIndex, outputQuantityToInput, outputWarnings } from "./preparations";
import type { EditorUnits } from "./ingredients";

export type PreparationIssue = {level:"error"|"warning";stepKey:string;target:string;title:string;message:string};
export function preparationIssues(draft:RecipeDraft, units:EditorUnits):PreparationIssue[] {
  const issues:PreparationIssue[]=[];
  const sources=outputIndex(draft), seen=new Set<string>();
  const {used,totals}=outputWarnings(draft);
  for(const [index,step] of draft.steps.entries()) {
    for(const output of step.outputs??[]) {
      const target=`output-${step.key}-${output.key}-name`, title=output.name.trim()||`Заготовка шага ${index+1}`;
      const add=(level:PreparationIssue["level"],message:string)=>issues.push({level,stepKey:step.key,target,title,message});
      if(!outputSchema.safeParse(output).success)add("error","Введите название заготовки (1–150 символов) и проверьте ключ.");
      if(seen.has(output.key))add("error","Повторяется ключ заготовки.");
      seen.add(output.key);
      if(output.name.trim()&&!used.has(output.key))add("warning","Заготовка не используется на последующих шагах.");
      if((totals.get(output.key)??0)>1e6)add("warning","Сумма долей заготовки больше 100%. Проверьте повторное использование.");
    }
    const usedHere=new Set<string>();
    for(const usage of step.outputUsages??[]) {
      const source=sources.get(usage.outputKey),target=`output-usage-${step.key}-${usage.outputKey}-card`,title=source?.output.name.trim()||`Заготовка на шаге ${index+1}`;
      const add=(message:string)=>issues.push({level:"error",stepKey:step.key,target,title,message});
      if(!source)add("Заготовка не найдена. Уберите эту связь.");
      else if(source.index>=index)add(`Заготовка получена на шаге ${source.index+1}. Переместите создающий шаг раньше использования.`);
      if(usedHere.has(usage.outputKey))add("Заготовка дважды указана на одном шаге.");
      usedHere.add(usage.outputKey);
      const q=usage.quantity;
      if(!outputUsageSchema.safeParse({outputKey:usage.outputKey,quantity:outputQuantityToInput(q)}).success)add("Проверьте расход заготовки: положительные количества (до 3 знаков), диапазон или доля до 100% (до 4 знаков процента).");
      if(q.type==="exact"||q.type==="range") {if(!units.numeric.some(u=>u.code===q.unit))add("Единица заготовки отсутствует в справочнике.");}
      else if(q.type==="qualitative"&&!units.qualitative.some(u=>u.code===q.value))add("Единица заготовки отсутствует в справочнике.");
    }
    if((step.outputs?.length??0)>500||(step.outputUsages?.length??0)>500)issues.push({level:"error",stepKey:step.key,target:`step-${step.key}-description`,title:`Шаг ${index+1}`,message:"На шаге допускается не более 500 заготовок и 500 связей с заготовками."});
  }
  return issues;
}
