import assert from "node:assert/strict";
import { newDraftRecord } from "../app/lib/recipe-editor/draft";
import { runPublicationFlow } from "../app/lib/recipe-editor/publication-flow";
import type { RecipeDraft } from "../app/types/recipe-draft";

async function main() {
  const record = newDraftRecord("user", "draft", 1);
  const photo = new Blob(["test"], {type:"image/webp"});
  record.draft.imageFile = photo;
  record.draft.steps = [{key:"step-a",description:"Смешать",durationMinutes:"",image:null,imageAlt:"",imageFile:photo,ingredients:[]}];
  const log:string[]=[];
  const path = `/api/recipe-images/${"a".repeat(64)}.webp`;
  const deps = {
    validate: () => { log.push("validate"); },
    checkPhotos: async () => { log.push("check"); },
    flush: async () => { log.push("flush");return true; },
    upload: async (file:Blob) => { assert.equal(file,photo); log.push("upload"); return path; },
    serialize: (draft:RecipeDraft) => { log.push("serialize"); assert.equal(draft.imageFile,null);assert.equal(draft.steps[0].imageFile,null); assert.equal(draft.image,path);assert.equal(draft.steps[0].image,path); return draft.title; },
    write: async (_input:string,slug:string|null) => { log.push(slug?"update":"create");return {id:1,slug:slug??"new-slug"}; },
    progress: () => {},
  };
  assert.equal((await runPublicationFlow(record,deps)).slug,"new-slug");
  assert.deepEqual([...log],["validate","check","flush","upload","serialize","create"]);
  assert.equal(record.draft.imageFile,photo);assert.equal(record.draft.steps[0].imageFile,photo);assert.equal(record.draft.image,null);
  log.length=0;
  assert.equal((await runPublicationFlow({...record,targetSlug:"old-slug"},deps)).slug,"old-slug");assert.equal(log.at(-1),"update");
  log.length=0;
  await assert.rejects(runPublicationFlow(record,{...deps,validate:()=>{throw Error("invalid");}})); assert.deepEqual([...log],[]);
  await assert.rejects(runPublicationFlow(record,{...deps,checkPhotos:async()=>{throw Error("photo");}}));assert.deepEqual([...log],["validate"]);
  log.length=0;
  await assert.rejects(runPublicationFlow(record,{...deps,flush:async()=>false}));assert.deepEqual([...log],["validate","check"]);
  log.length=0;
  await assert.rejects(runPublicationFlow(record,{...deps,upload:async()=>{throw Error("upload");}}));assert.deepEqual([...log],["validate","check","flush"]);
  log.length=0;
  await assert.rejects(runPublicationFlow(record,{...deps,write:async()=>{log.push("write");throw Error("network");}}));assert.deepEqual([...log],["validate","check","flush","upload","serialize","write"]);
  assert.equal(record.draft.imageFile,photo);
  console.log("Publication flow: 7 scenarios passed (injected I/O).");
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
