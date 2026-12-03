"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { isPublicRecipeImage, uploadedImageFilename } from "../../lib/recipe-images/paths";
import styles from "./RecipeView.module.css";
export default function RecipeImage({ image, file, alt, step = false }: { image: string | null; file?: Blob | null; alt: string; step?: boolean }) {
  const [local, setLocal] = useState<{ file: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocal({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const className = step ? styles.stepImage : styles.mainImage;
  if (file) {
    if (local?.file !== file) return null;
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={className} src={local.url} alt={alt} />;
  }
  return image && isPublicRecipeImage(image) ? <Image className={className} src={image} alt={alt} width={step ? 720 : 960} height={step ? 480 : 640} sizes="(max-width: 900px) 100vw, 900px" unoptimized={Boolean(uploadedImageFilename(image))} /> : null;
}
