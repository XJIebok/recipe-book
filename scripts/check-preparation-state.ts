import assert from "node:assert/strict";
import { newDraftRecord } from "../app/lib/recipe-editor/draft";
import { recipeEditorReducer, type EditorAction } from "../app/lib/recipe-editor/reducer";
import { hasPreparations, inputToOutputQuantity, outputIndex, outputQuantityToInput, outputWarnings } from "../app/lib/recipe-editor/preparations";
import { recipeDetailsToDraft } from "../app/lib/recipe-editor/edit-draft";
import { scaleQuantity } from "../app/lib/recipe-calculations";
import type { DraftStep, DraftOutputQuantity } from "../app/types/recipe-draft";
import type { RecipeDetailsDTO } from "../app/types/recipes";
import { encodeDraftRecord, decodeDraftRecord } from "../app/lib/recipe-editor/draft-media-storage";

function step(key:string):DraftStep{return {key,description:key,durationMinutes:"",image:null,imageAlt:"",imageFile:null,ingredients:[]};}
async function main(){
  let record=newDraftRecord("owner","draft",100);
  const act=(action:EditorAction)=>{record=recipeEditorReducer(record,{...action,now:record.updatedAt+1});};
  act({type:"step-add",step:step("a")});act({type:"step-add",step:step("b")});act({type:"step-add",step:step("c")});
  assert.equal(hasPreparations(record.draft),false);
  act({type:"output-add",key:"a",output:{key:"puree",name:"Пюре"}});
  act({type:"output-add",key:"a",output:{key:"other",name:"Пюре"}});
  const before=record;
  act({type:"output-usage-add",key:"a",outputKey:"puree"});assert.equal(record,before);
  act({type:"output-usage-add",key:"b",outputKey:"puree"});
  const added=record;
  act({type:"output-usage-add",key:"b",outputKey:"puree"});assert.equal(record,added);
  act({type:"output-usage-quantity",key:"b",outputKey:"puree",quantity:{type:"exact",amount:"100",unit:"g"}});
  act({type:"output-name",key:"a",outputKey:"puree",name:"Клубничное пюре"});
  assert.equal(outputIndex(record.draft).get("puree")?.output.name,"Клубничное пюре");
  act({type:"step-move",key:"a",direction:1});
  assert.equal(outputIndex(record.draft).get("puree")?.index,1);
  assert.equal(record.draft.steps[0].outputUsages?.[0].outputKey,"puree");
  assert.deepEqual(record.draft.steps[0].outputUsages?.[0].quantity,{type:"exact",amount:"100",unit:"g"});
  act({type:"step-move",key:"a",direction:-1});
  act({type:"output-usage-quantity",key:"b",outputKey:"puree",quantity:{type:"fraction",percent:"75"}});
  act({type:"output-usage-add",key:"c",outputKey:"puree"});
  act({type:"output-usage-quantity",key:"c",outputKey:"puree",quantity:{type:"fraction",percent:"50"}});
  assert.equal(outputWarnings(record.draft).totals.get("puree"),1_250_000);
  assert.equal(outputWarnings(record.draft).used.has("other"),false);
  const variants:DraftOutputQuantity[]=[{type:"fraction",percent:"33,3333"},{type:"exact",amount:"100.125",unit:"g"},{type:"range",min:"10",max:"20",unit:"ml"},{type:"qualitative",value:"to-taste"},{type:"remaining"},{type:"unspecified"}];
  for(const q of variants){const serialized=outputQuantityToInput(q);assert.deepEqual(outputQuantityToInput(inputToOutputQuantity(serialized)),serialized);}
  assert.ok(Number.isNaN((outputQuantityToInput({type:"fraction",percent:""}) as {fraction:number}).fraction));
  assert.ok(Number.isNaN((outputQuantityToInput({type:"fraction",percent:"1.23456"}) as {fraction:number}).fraction));
  assert.deepEqual(scaleQuantity({type:"exact",amount:100,unit:"g"},2),{type:"exact",amount:200,unit:"g"});
  assert.deepEqual(scaleQuantity({type:"range",min:10,max:20,unit:"ml"},2),{type:"range",min:20,max:40,unit:"ml"});
  const stored=await encodeDraftRecord(record);assert.deepEqual(await decodeDraftRecord(structuredClone(stored)),record);
  act({type:"output-remove",key:"a",outputKey:"puree"});assert.equal(record.draft.steps.flatMap(s=>s.outputUsages??[]).length,0);assert.ok(outputIndex(record.draft).has("other"));
  act({type:"output-usage-add",key:"c",outputKey:"other"});act({type:"step-remove",key:"a"});assert.equal(record.draft.steps.flatMap(s=>s.outputUsages??[]).length,0);assert.equal(hasPreparations(record.draft),false);
  const common={image:null,imageAlt:null,durationMinutes:null,ingredients:[]};
  const dto:RecipeDetailsDTO={id:1,slug:"sample",title:"Пюре",summary:"Проверка",cuisine:null,baseServings:4,cookingTimeMinutes:5,image:null,imageAlt:null,videoUrl:null,isFavorite:false,author:null,ingredients:[],steps:[{...common,id:5,position:1,description:"Создать",outputs:[{id:8,name:"Пюре"}]},{...common,id:6,position:2,description:"Использовать",outputUsages:[{outputId:8,quantity:{type:"remaining"}}]}]};
  const draft=recipeDetailsToDraft(dto);assert.equal(draft.steps[0].outputs?.[0].key,"output-8");assert.deepEqual(draft.steps[1].outputUsages?.[0],{outputKey:"output-8",quantity:{type:"remaining"}});
  console.log("Preparation state: keys, rename, order, deletion, six amount types, scaling, media codec and edit mapping passed.");
}
void main().catch(cause=>{console.error(cause);process.exitCode=1;});
