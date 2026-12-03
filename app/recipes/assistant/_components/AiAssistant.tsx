"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "../../../providers/AuthProvider";
import { buildAiPrompt } from "../../../lib/ai-assistant/prompt-builder";
import type { AiDictionaries, AiPromptRequest, AiPromptResult } from "../../../lib/ai-assistant/types";
import AiPromptForm from "./AiPromptForm";
import AiPromptPreview from "./AiPromptPreview";
import AiJsonImportForm from "./AiJsonImportForm";
import styles from "../Assistant.module.css";

export default function AiAssistant({ownerId,dictionaries,importOnly}:{ownerId:string;dictionaries:AiDictionaries;importOnly:boolean}) {
  const {user,status,pending}=useAuth();
  if(status==="loading" || pending) return <p role="status">Проверяем сессию…</p>;
  if(!user || user.id!==ownerId) return <div className={styles.panel}><p role="alert">Сессия изменилась. Войдите в аккаунт или обновите страницу.</p><Link href="/auth/login" className="main-link">Ко входу</Link></div>;
  if(importOnly)return <div className={styles.workspace}><Link className="main-link" href="/recipes/assistant">К подготовке промпта</Link><AiJsonImportForm key={ownerId} ownerId={ownerId} dictionaries={dictionaries} standalone/></div>;
  return <PromptWorkspace key={ownerId} ownerId={ownerId} dictionaries={dictionaries}/>;
}

function PromptWorkspace({ownerId,dictionaries}:{ownerId:string;dictionaries:AiDictionaries}) {
  const [result,setResult]=useState<AiPromptResult|null>(null);
  const [error,setError]=useState("");
  function generate(request:AiPromptRequest) {
    setError("");
    try {setResult(buildAiPrompt(request,dictionaries));}
    catch(cause) {setResult(null);setError(cause instanceof Error?cause.message:"Не удалось сформировать промпт.");}
  }
  function invalidate(){setResult(null);setError("");}
  return <div className={styles.workspace}>
    <a href="#import" className="main-link">Уже есть JSON? Перейти к импорту</a>
    <AiPromptForm dictionaries={dictionaries} onGenerate={generate} onChange={invalidate}/>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {result&&<AiPromptPreview key={result.text} result={result}/>}
    <AiJsonImportForm ownerId={ownerId} dictionaries={dictionaries}/>
  </div>;
}
