// The rules being edited in GroupSettingsDialog, against the ones they're edited from, which can change meanwhile
// (another admin's edit, newer details).

export interface RulesDraft {
  rulesOn: boolean;
  rulesText: string;
}

/** Whether the user has changed the rules from the saved ones. */
export function rulesEdited(draft: RulesDraft, saved: RulesDraft): boolean {
  return draft.rulesOn !== saved.rulesOn || draft.rulesText !== saved.rulesText;
}

/** The draft once `newer` rules take the place of `saved`: it follows them, but for what the user has edited. Text they
 *  haven't typed over is the newer text, even if they switched the rules on or off. */
export function followRules(draft: RulesDraft, saved: RulesDraft, newer: RulesDraft): RulesDraft {
  return {
    rulesOn: rulesEdited(draft, saved) ? draft.rulesOn : newer.rulesOn,
    rulesText: draft.rulesText === saved.rulesText ? newer.rulesText : draft.rulesText,
  };
}
