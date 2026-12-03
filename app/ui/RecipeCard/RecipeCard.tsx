"use client";
import Image from "next/image";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { CUISINE_LABELS } from "../../data/cuisines";
import { isPublicRecipeImage, uploadedImageFilename } from "../../lib/recipe-images/paths";
import type { RecipeCardDTO } from "../../types/recipes";
import styles from "./RecipeCard.module.css";

type Props = { recipe: RecipeCardDTO; onOpen?: (event: MouseEvent<HTMLButtonElement>) => void; showFavorite?: boolean; actions?: ReactNode; footer?: ReactNode };
export default function RecipeCard({recipe,onOpen,showFavorite=false,actions,footer}: Props) {
  const content = <>
    <span className={styles.imageWrap}>{recipe.image && isPublicRecipeImage(recipe.image) ? <Image src={recipe.image} alt={recipe.imageAlt || recipe.title} fill unoptimized={Boolean(uploadedImageFilename(recipe.image))} sizes="(max-width: 530px) calc(100vw - 24px), (max-width: 790px) 45vw, 300px" className={styles.image}/> : <span className={styles.placeholder}>Фото пока отсутствует</span>}</span>
    <span className={styles.content}>
      <span className={styles.title}>{recipe.title}</span><span className={styles.description}>{recipe.summary}</span>
      <span className={styles.meta}>{recipe.cuisine ? CUISINE_LABELS[recipe.cuisine] : "Кухня не указана"} · {recipe.cookingTimeMinutes} мин.</span>
      {showFavorite && recipe.isFavorite && <span className={styles.favorite}>★ В избранном</span>}
    </span>
  </>;
  return <article className={styles.card} data-recipe-id={recipe.id}>
    {onOpen ? <button type="button" className={styles.open} aria-haspopup="dialog" onClick={onOpen}>{content}</button> : <Link className={styles.open} href={`/recipes/${encodeURIComponent(recipe.slug)}`}>{content}</Link>}
    {actions && <div className={styles.actions}>{actions}</div>}
    {footer && <div className={styles.footer}>{footer}</div>}
  </article>;
}
