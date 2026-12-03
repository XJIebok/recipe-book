import type { ReactNode } from "react";
import styles from "./RecipeEditor.module.css";
import layout from "./StepsSection.module.css";

export default function UsageCard({id,name,summary,onRemove,children,invalid=false}:{id:string;name:string;summary:string;onRemove:()=>void;children:ReactNode;invalid?:boolean}) {
  return <li className={layout.usageRow} id={id} tabIndex={-1}>
    <div className={layout.collapsibleUsage}>
      <details data-usage-editor open>
        <summary className={layout.usageSummary}>
          <span><strong>{name}</strong><span className={invalid?styles.error:styles.meta}>{summary}</span></span>
        </summary>
        <div className={layout.usageBody}>{children}</div>
      </details>
      <button type="button" className={`${styles.iconButton} ${styles.removeIcon} ${layout.usageRemove}`} title="Убрать из шага" aria-label={`Убрать ${name} из шага`} onClick={onRemove}>×</button>
    </div>
  </li>;
}
