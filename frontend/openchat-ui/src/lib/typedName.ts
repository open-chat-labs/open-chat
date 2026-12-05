// A delete that asks for the name to be typed first (DeleteGroupDialog, the app's native delete sheet): what's typed
// matches the name with case and the spaces around either aside.
export function nameTyped(typed: string, name: string): boolean {
  return typed.trim().toLowerCase() === name.trim().toLowerCase();
}
