import assert from "node:assert/strict";
import {decodeAiResponse,readAiResponseFile,MAX_AI_RESPONSE_BYTES} from "../app/lib/ai-assistant/response-reader";

async function main(){
  const raw='{"formatVersion":2}';
  for(const text of [raw,`\uFEFF ${raw}\n`,`\`\`\`json\n${raw}\n\`\`\``,`\`\`\`\r\n${raw}\r\n\`\`\``])assert.equal(decodeAiResponse(text).kind,"recipe");
  for(const text of ["", "null", "[]", "42", "{}{}", "Вот JSON: {}", "{", "```json\n{}\n```\nОбъяснение", "я".repeat(MAX_AI_RESPONSE_BYTES/2+1)])assert.equal(decodeAiResponse(text).kind,"invalid");
  const service={missingIngredients:[{name:"Мисо",reason:"Нет в списке"}],questions:["Допустима замена?"]};
  assert.deepEqual(decodeAiResponse(JSON.stringify(service)),{kind:"clarification",data:service});
  assert.equal(decodeAiResponse(JSON.stringify({missingIngredients:[],questions:["Где фото?"]})).kind,"clarification");
  for(const value of [{missingIngredients:[]},{questions:[]},{missingIngredients:[],questions:[]},{missingIngredients:[{name:"",reason:"Нет"}],questions:[]},{missingIngredients:[],questions:[7]},{...service,formatVersion:2}])assert.equal(decodeAiResponse(JSON.stringify(value)).kind,"invalid");
  assert.equal(await readAiResponseFile(new Blob(["\uFEFF",raw])),raw);
  await assert.rejects(readAiResponseFile(new Blob([new Uint8Array([0xff,0xff])])),/UTF-8/);
  await assert.rejects(readAiResponseFile(new Blob(["x".repeat(MAX_AI_RESPONSE_BYTES+1)])),/256/);
  console.log("AI response reader: JSON, fences, clarification, UTF-8 and size checks passed.");
}
void main().catch(cause=>{console.error(cause);process.exitCode=1;});
