import { recipePhotoAlt } from "../../lib/recipe-editor/photo-alt";
import PhotoField from "./PhotoField";
import { replacementPhotoIssue } from "../../lib/recipe-editor/photos";
import type { CuisineCode } from "../../data/cuisines";
import { CUISINE_LABELS } from "../../data/cuisines";
import type { RecipeDraft } from "../../types/recipe-draft";
import type { EditorAction } from "../../lib/recipe-editor/reducer";
import styles from "./RecipeEditor.module.css";
import layout from "./BasicInfoSection.module.css";

type Props = { draft: RecipeDraft; cuisines: readonly CuisineCode[]; change: (action: EditorAction) => void };
export default function BasicInfoSection({ draft, cuisines, change }: Props) {
  function patch(value: Extract<EditorAction, { type: "basic" }>["patch"]) { change({ type: "basic", patch: value }); }
  return (
    <div className={styles.fields}>
      <div className={styles.photoTextLayout}>
        <PhotoField targetId="editor-main-photo" media={draft} label="Фотография готового блюда" alt={recipePhotoAlt(draft.title)} validate={(file) => replacementPhotoIssue(draft, draft, file)} onChange={(patch) => change({ type: "recipe-photo", patch })} />
        <div className={styles.fields}>
          <label htmlFor="editor-title">Название рецепта *</label>
          <input id="editor-title" value={draft.title} maxLength={200} onChange={(e) => patch({ title: e.target.value })} />
          <label htmlFor="editor-summary">Описание *</label>
          <textarea id="editor-summary" rows={4} value={draft.summary} maxLength={10000} onChange={(e) => patch({ summary: e.target.value })} />
        </div>
      </div>
      <div className={layout.basicGrid}>
        <div className={`${styles.fields} ${layout.cuisine}`}>
          <label htmlFor="editor-cuisine">Кухня</label>
          <select id="editor-cuisine" value={draft.cuisine} onChange={(e) => {
            const value = cuisines.find((code) => code === e.target.value) ?? "";
            patch({ cuisine: value });
          }}>
            <option value="">Не указана</option>
            {cuisines.map((code) => <option value={code} key={code}>{CUISINE_LABELS[code]}</option>)}
          </select>
        </div>
        <div className={styles.fields}>
          <label htmlFor="editor-servings">Порции *</label>
          <input id="editor-servings" inputMode="numeric" value={draft.baseServings} onChange={(e) => patch({ baseServings: e.target.value })} />
        </div>
        <div className={styles.fields}>
          <label htmlFor="editor-minutes">Время, мин. *</label>
          <input id="editor-minutes" inputMode="numeric" value={draft.cookingTimeMinutes} onChange={(e) => patch({ cookingTimeMinutes: e.target.value })} />
        </div>
      </div>
      <label htmlFor="editor-video">Ссылка на видео (HTTPS, необязательно)</label>
      <input id="editor-video" type="url" value={draft.videoUrl} maxLength={2048} onChange={(e) => patch({ videoUrl: e.target.value })} />
      <p className={styles.meta}>* Обязательные поля для будущей публикации. Можно оставить их пустыми в черновике.</p>
    </div>
  );
}
