"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { useAuth,type UserDTO } from "../../providers/AuthProvider";
import { fetchRecipeCards, deleteRecipe, RecipeApiError, recipeErrorMessage } from "../../lib/recipe-api";
import type { RecipeCardDTO } from "../../types/recipes";
import RecipeCard from "../../ui/RecipeCard/RecipeCard";
import RecipeActions from "./RecipeActions";
import FavoritesSection from "./FavoritesSection";
import DraftsSection from "./DraftsSection";
import styles from "../Account.module.css";
export type AccountTab = "mine"|"favorites"|"drafts";
export default function AccountProfile({tab}:{tab:AccountTab}) {
  const {user,status,error,refresh}=useAuth();
  if(status==="loading")return <main><h1>Личный кабинет</h1><p role="status">Проверяем сессию…</p></main>;
  if(!user)return <main><h1>Личный кабинет</h1><p>Вы не вошли в учётную запись.</p>{error&&<><p role="alert">{error}</p><button className="secondary-button" type="button" onClick={()=>void refresh()}>Повторить проверку</button></>}<Link className="main-link" href="/auth/login">Перейти ко входу</Link></main>;
  return <Profile key={user.id} user={user} tab={tab}/>;
}
function Profile({user,tab}:{user:UserDTO;tab:AccountTab}) {
  const {pending,logout,refresh}=useAuth();
  const [recipes,setRecipes]=useState<RecipeCardDTO[]|null>(null);const [error,setError]=useState("");const [attempt,setAttempt]=useState(0);
  const [deleting,setDeleting]=useState<number|null>(null);const lock=useRef(false);const active=useRef(false);const heading=useRef<HTMLHeadingElement>(null);
  const [notice,setNotice]=useState("");const [logoutError,setLogoutError]=useState("");
  useEffect(()=>{
    active.current=true;const controller=new AbortController();
    void fetchRecipeCards(controller.signal,"mine").then(items=>{if(!controller.signal.aborted)setRecipes(items);}).catch(cause=>{if(!controller.signal.aborted){setError(recipeErrorMessage(cause));if(cause instanceof RecipeApiError&&cause.status===401)void refresh();}});
    return()=>{active.current=false;controller.abort();};
  },[attempt,refresh]);
  async function remove(recipe:RecipeCardDTO){
    if(lock.current||pending||!window.confirm(`Удалить рецепт «${recipe.title}»? Он исчезнет из каталога и избранного. Это действие необратимо. Локальные черновики изменений останутся на устройстве, но сохранить их поверх удалённого рецепта будет невозможно.`))return;
    lock.current=true;setDeleting(recipe.id);setError("");setNotice("");
    try{await deleteRecipe(recipe.slug);if(active.current){heading.current?.focus();setRecipes(items=>items?.filter(item=>item.id!==recipe.id)??null);setNotice(`Рецепт «${recipe.title}» удалён.`);}}
    catch(cause){if(active.current){setError(recipeErrorMessage(cause));if(cause instanceof RecipeApiError&&cause.status===401)void refresh();}}
    finally{lock.current=false;if(active.current)setDeleting(null);}
  }
  return <main className={styles.page}>
    <div className={styles.profile}>
      <div className={styles.cover} aria-hidden="true"/>
      <div className={styles.profileBody}>
        <div className={styles.profileRow}><div className={styles.avatar} aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 29c-10-2-10-14 0-15 3-10 17-10 20 0 10 1 10 13 0 15v10H14Z"/><path d="M14 33h20M20 22v7m8-7v7"/></svg></div>
          <div className={styles.identity}><p className={styles.note}>Личный кабинет</p><h1>{user.name}</h1></div>
          <details className={styles.settings}><summary aria-label="Настройки аккаунта" title="Настройки аккаунта">⚙</summary><div className={styles.settingsPanel}><h2>Аккаунт</h2><p className={styles.note}>Email</p><p>{user.email}</p><button type="button" className="secondary-button" disabled={pending||deleting!==null} onClick={()=>{setLogoutError("");void logout().catch(cause=>setLogoutError(recipeErrorMessage(cause)));}}>{pending?"Выход…":"Выйти"}</button>{logoutError&&<p role="alert" className={styles.error}>{logoutError}</p>}</div></details>
        </div>
        <div className={styles.stat}><strong>{recipes===null?"—":recipes.length}</strong><span>Опубликовано рецептов</span></div>
      </div>
    </div>
    <div className={styles.tabsPanel}>
      <nav className={styles.tabs} aria-label="Разделы личного кабинета">{([["mine","Мои рецепты"],["favorites","Избранное"],["drafts","Черновики"]] as const).map(([id,label])=><Link key={id} href={`/account?tab=${id}`} scroll={false} aria-current={tab===id?"page":undefined}>{label}</Link>)}</nav>
      {tab==="mine"?<section className={styles.tabContent} aria-labelledby="mine-heading">
        <div className={styles.listHeading}><h2 id="mine-heading" ref={heading} tabIndex={-1}>Мои рецепты</h2><Link className="main-link" href="/recipes/new">+ Создать</Link></div>
        <p role="status" className={styles.notice}>{notice}</p>{error&&<div><p role="alert" className={styles.error}>{error}</p><button type="button" className="secondary-button" disabled={deleting!==null} onClick={()=>{setError("");setRecipes(null);setAttempt(n=>n+1);}}>Обновить список</button></div>}
        {recipes===null?(!error&&<p role="status">Загружаем рецепты…</p>):recipes.length===0?<p>У вас пока нет опубликованных рецептов.</p>:<div className={styles.grid}>{recipes.map(recipe=><RecipeCard key={recipe.id} recipe={recipe} actions={recipe.author?.id===user.id?<RecipeActions slug={recipe.slug} title={recipe.title} disabled={pending||deleting!==null} onDelete={()=>void remove(recipe)}/>:undefined} footer={deleting===recipe.id?<p role="status">Удаляем…</p>:undefined}/>)}</div>}
      </section>:tab==="favorites"?<FavoritesSection/>:<DraftsSection ownerId={user.id}/>}
    </div>
  </main>;
}
