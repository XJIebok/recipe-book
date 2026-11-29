import assert from "node:assert/strict";
import { newEditDraft, recipeDetailsToDraft } from "../app/lib/recipe-editor/edit-draft";
import { draftUsageFraction } from "../app/lib/recipe-editor/step-fractions";
import { runPublicationFlow } from "../app/lib/recipe-editor/publication-flow";
import type { RecipeDetailsDTO } from "../app/types/recipes";
const photo = "/api/recipe-images/" + "a".repeat(64) + ".webp";
const recipe: RecipeDetailsDTO = {
  id: 42, slug: "test-cake", title: "Торт", summary: "Описание", cuisine: null, baseServings: 4, cookingTimeMinutes: 60,
  image: photo, imageAlt: "Торт", author: { id: "owner", name: "Автор" }, isFavorite: false, videoUrl: null,
  ingredients: [
    {id:7,ingredientId:"flour",name:"Мука",quantity:{type:"exact",amount:200,unit:"g"}},
    {id:9,ingredientId:"flour",name:"Мука",quantity:{type:"range",min:10,max:20,unit:"g"}},
    {id:11,ingredientId:"salt",name:"Соль",quantity:{type:"qualitative",value:"to-taste"}},
  ],
  steps: [
    {id:20,position:2,description:"Выпечь",image:null,imageAlt:null,durationMinutes:0,ingredients:[{recipeIngredientId:9,fraction:0.000001}]},
    {id:19,position:1,description:"Смешать",image:photo,imageAlt:"Фото шага",durationMinutes:null,ingredients:[{recipeIngredientId:7,fraction:0.5},{recipeIngredientId:11,fraction:null}]},
  ],
};
async function main(){
  const before=JSON.stringify(recipe);
  const record=newEditDraft("owner","edit-id",123,"all",recipe);
  assert.equal(record.targetSlug,recipe.slug);assert.equal(record.ownerId,"owner");assert.equal(record.revision,0);assert.equal(record.mode,"all");
  assert.deepEqual(record.draft.ingredients.map(i=>i.key),["ingredient-7","ingredient-9","ingredient-11"]);
  assert.deepEqual(record.draft.ingredients.map(i=>i.quantity),[{type:"exact",amount:"200",unit:"g"},{type:"range",min:"10",max:"20",unit:"g"},{type:"qualitative",value:"to-taste"}]);
  assert.deepEqual(record.draft.steps.map(s=>s.key),["step-19","step-20"]);
  assert.deepEqual(record.draft.steps.map(s=>s.durationMinutes),["","0"]);
  assert.deepEqual(record.draft.steps.map(s=>s.ingredients.map(u=>[u.ingredientKey,draftUsageFraction(u)])),[[["ingredient-7",0.5],["ingredient-11",null]],[["ingredient-9",0.000001]]]);
  assert.equal(record.draft.image,photo);assert.equal(record.draft.imageFile,null);assert.equal(record.draft.steps[0].image,photo);assert.equal(record.draft.steps[0].imageFile,null);
  assert.equal(JSON.stringify(recipe),before);
  assert.throws(()=>newEditDraft("other","edit-id",123,"all",recipe));
  assert.throws(()=>recipeDetailsToDraft({...recipe,ingredients:[]}));
  let uploads=0;
  await runPublicationFlow(record,{validate:()=>{},checkPhotos:async()=>{},flush:async()=>true,upload:async()=>{uploads++;return photo;},serialize:d=>d,write:async(d,slug)=>{assert.equal(slug,recipe.slug);assert.equal(d.image,photo);return {id:42,slug:recipe.slug};},progress:()=>{}});
  assert.equal(uploads,0);
  console.log("Edit draft: mapping, ownership, links, quantities, existing images and PUT target passed.");
}
void main().catch(cause=>{console.error(cause);process.exitCode=1;});
