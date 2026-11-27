import type { DraftRecord, EditorMode, RecipeDraft } from "../../types/recipe-draft";

export function emptyRecipeDraft(): RecipeDraft {
  return {
    title: "", summary: "", cuisine: "", baseServings: "", cookingTimeMinutes: "",
    videoUrl: "", image: null, imageAlt: "", imageFile: null, ingredients: [], steps: [],
  };
}

export function newDraftRecord(ownerId: string, id: string, now: number, mode: EditorMode = "steps"): DraftRecord {
  return {
    version: 1, ownerId, id, targetSlug: null, createdAt: now, updatedAt: now,
    revision: 0, mode, section: "basic", draft: emptyRecipeDraft(),
  };
}
