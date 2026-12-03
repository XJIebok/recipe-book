import type { DraftOutputQuantity, RecipeDraft } from "../../types/recipe-draft";
import type { PreparationUsageAmount } from "../../types/recipes";
import { draftNumber, draftUsageFraction, usagePercentText } from "./step-fractions";

export function hasPreparations(draft: RecipeDraft): boolean {
  return draft.steps.some(step => Boolean(step.outputs?.length || step.outputUsages?.length));
}
export function outputQuantityToInput(q: DraftOutputQuantity): PreparationUsageAmount {
  switch(q.type) {
    case "fraction": return {type:q.type,fraction:draftUsageFraction({ingredientKey:"",fraction:q.percent,fractionFormat:"percent"}) ?? NaN};
    case "exact": return {...q,amount:draftNumber(q.amount)};
    case "range": return {...q,min:draftNumber(q.min),max:draftNumber(q.max)};
    default: return {...q};
  }
}
export function inputToOutputQuantity(q: PreparationUsageAmount): DraftOutputQuantity {
  switch(q.type) {
    case "fraction": return {type:q.type,percent:usagePercentText({ingredientKey:"",fraction:String(q.fraction)})};
    case "exact": return {...q,amount:String(q.amount)};
    case "range": return {...q,min:String(q.min),max:String(q.max)};
    default: return {...q};
  }
}
export function outputIndex(draft: RecipeDraft) {
  return new Map(draft.steps.flatMap((step,index)=>(step.outputs ?? []).map(output=>[output.key,{output,index,stepKey:step.key}] as const)));
}
export function removeOutputLinks(draft: RecipeDraft, keys: ReadonlySet<string>): RecipeDraft {
  return {...draft,steps:draft.steps.map(step=>step.outputUsages?.some(u=>keys.has(u.outputKey)) ? {...step,outputUsages:step.outputUsages.filter(u=>!keys.has(u.outputKey))} : step)};
}
export function outputWarnings(draft: RecipeDraft) {
  const used = new Set<string>(), totals = new Map<string,number>();
  for (const step of draft.steps) for (const usage of step.outputUsages ?? []) {
    used.add(usage.outputKey);
    const q=outputQuantityToInput(usage.quantity);
    if(q.type==="fraction" && Number.isFinite(q.fraction) && q.fraction>0 && q.fraction<=1) totals.set(usage.outputKey,(totals.get(usage.outputKey)??0)+Math.round(q.fraction*1e6));
  }
  return {used,totals};
}
