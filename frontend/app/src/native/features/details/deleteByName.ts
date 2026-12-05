import { nameTyped } from "@openchat/ui/src/lib/typedName";

// Deleting a group, channel or community from its details: the owner types its name first, as the
// web's delete dialog asks (DeleteGroupDialog, on the same `nameTyped`), and only then is the
// delete sent (with its Undo, as before).

/** Sends the delete (`remove`) only once what's typed is the name; says whether it did. */
export function deleteIfNamed(typed: string, name: string, remove: () => void): boolean {
    if (!nameTyped(typed, name)) return false;
    remove();
    return true;
}
