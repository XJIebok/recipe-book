import type { DraftOutputQuantity, DraftOutputUsage } from "../../types/recipe-draft";
import type { EditorAction } from "../../lib/recipe-editor/reducer";
import { ingredientQuantityText, type EditorUnits } from "../../lib/recipe-editor/ingredients";
import { outputQuantityToInput } from "../../lib/recipe-editor/preparations";
import { outputQuantitySchema } from "../../lib/recipe-import/validation";
import UsageCard from "./UsageCard";
import styles from "./RecipeEditor.module.css";
import layout from "./StepsSection.module.css";

const types=[ ["unspecified","Не указано"],["fraction","Относительная доля"],["exact","Точное количество"],["range","Диапазон"],["qualitative","Качественное количество"],["remaining","Весь остаток"] ] as const;
function quantityText(q:DraftOutputQuantity,units:EditorUnits):string {
  if(!outputQuantitySchema.safeParse(outputQuantityToInput(q)).success)return "Проверьте расход";
  if(q.type==="fraction")return `${q.percent}%`;
  if(q.type==="remaining")return "Весь остаток";
  if(q.type==="unspecified")return "Количество не указано";
  return ingredientQuantityText(q,units);
}
export default function OutputUsageRow({usage,stepKey,source,units,change,index}:{usage:DraftOutputUsage;stepKey:string;source:{output:{name:string};index:number}|undefined;units:EditorUnits;change:(a:EditorAction)=>void;index:number}) {
  const id=`output-usage-${stepKey}-${usage.outputKey}`,q=usage.quantity,name=source?.output.name.trim()||"Заготовка без названия";
  const invalidSource=!source||source.index>=index;
  const invalidQuantity=!outputQuantitySchema.safeParse(outputQuantityToInput(q)).success||((q.type==="exact"||q.type==="range")&&!units.numeric.some(u=>u.code===q.unit))||(q.type==="qualitative"&&!units.qualitative.some(u=>u.code===q.value));
  function update(quantity:DraftOutputQuantity){change({type:"output-usage-quantity",key:stepKey,outputKey:usage.outputKey,quantity});}
  function setType(type:DraftOutputQuantity["type"]){
    if(type===q.type)return;
    if(type==="fraction")update({type,percent:"100"});
    else if(type==="exact"||type==="range"){
      const unit=q.type==="exact"||q.type==="range"?q.unit:units.numeric[0]?.code;
      if(!unit)return;
      update(type==="exact"?{type,amount:"",unit}:{type,min:"",max:"",unit});
    } else if(type==="qualitative") {const value=units.qualitative[0]?.code;if(value)update({type,value});}
    else update({type});
  }
  return <UsageCard id={`${id}-card`} name={name} summary={invalidSource?"Нарушена связь с заготовкой":quantityText(q,units)} invalid={invalidSource||invalidQuantity} onRemove={()=>{
    document.getElementById(`step-add-usage-${stepKey}`)?.focus();change({type:"output-usage-remove",key:stepKey,outputKey:usage.outputKey});
  }}>
    <p className={invalidSource?styles.error:styles.meta}>{source?`Заготовка · Шаг ${source.index+1}${invalidSource?" (должен быть раньше)":""}`:"Заготовка отсутствует"}</p>
    <div className={styles.fields}>
      <label htmlFor={`${id}-type`}>Тип расхода</label>
      <select id={`${id}-type`} value={q.type} onChange={e=>{const type=types.find(t=>t[0]===e.target.value)?.[0];if(type)setType(type);}}>
        {types.map(([type,label])=><option key={type} value={type} disabled={((type==="exact"||type==="range")&&!units.numeric.length)||(type==="qualitative"&&!units.qualitative.length)}>{label}</option>)}
      </select>
      {q.type==="fraction"&&<><label htmlFor={`${id}-percent`}>Доля, %</label><div className={layout.percentInput}><input id={`${id}-percent`} inputMode="decimal" value={q.percent} onChange={e=>update({...q,percent:e.target.value})}/><button type="button" className={styles.iconButton} aria-label="Очистить долю" onClick={()=>update({type:"unspecified"})}>×</button></div><div className={layout.percentControls}>{["100","50"].map(p=><button type="button" className={layout.percentPreset} key={p} aria-pressed={q.percent===p} onClick={()=>update({type:"fraction",percent:p})}>{p}%</button>)}</div><p className={styles.meta}>Доля от первоначального выхода, не от остатка.</p></>}
      {(q.type==="exact"||q.type==="range")&&<div className={layout.outputQuantityFields}>
        {q.type==="exact"?<div className={styles.fields}><label htmlFor={`${id}-amount`}>Количество</label><input id={`${id}-amount`} inputMode="decimal" value={q.amount} onChange={e=>update({...q,amount:e.target.value})}/></div>:<><div className={styles.fields}><label htmlFor={`${id}-min`}>От</label><input id={`${id}-min`} inputMode="decimal" value={q.min} onChange={e=>update({...q,min:e.target.value})}/></div><div className={styles.fields}><label htmlFor={`${id}-max`}>До</label><input id={`${id}-max`} inputMode="decimal" value={q.max} onChange={e=>update({...q,max:e.target.value})}/></div></>}
        <div className={styles.fields}><label htmlFor={`${id}-unit`}>Единица</label><select id={`${id}-unit`} value={q.unit} onChange={e=>{const unit=units.numeric.find(u=>u.code===e.target.value)?.code;if(unit)update({...q,unit});}}>{!units.numeric.some(u=>u.code===q.unit)&&<option value={q.unit}>{q.unit} (нет в справочнике)</option>}{units.numeric.map(u=><option key={u.code} value={u.code}>{u.name}</option>)}</select></div>
      </div>}
      {q.type==="qualitative"&&<><label htmlFor={`${id}-value`}>Указание</label><select id={`${id}-value`} value={q.value} onChange={e=>{const value=units.qualitative.find(u=>u.code===e.target.value)?.code;if(value)update({...q,value});}}>{!units.qualitative.some(u=>u.code===q.value)&&<option value={q.value}>{q.value} (нет в справочнике)</option>}{units.qualitative.map(u=><option key={u.code} value={u.code}>{u.name}</option>)}</select></>}
      {q.type==="remaining"&&<p className={styles.meta}>Использовать всё оставшееся количество. Масса остатка не вычисляется.</p>}
      {invalidQuantity&&<p className={styles.error}>Проверьте количество и единицу измерения.</p>}
    </div>
  </UsageCard>;
}
