import type { Attachment } from "svelte/attachments";

// A key that repeats while it's held, as a keyboard's does (the emoji panel's backspace): `act`
// runs as it's pressed, again once it's been held a moment, then over and over until it's let go
// (or the press is cancelled: a scroll took it, the element went). Pressed from the keyboard
// (Enter, Space), it runs once.

/** How long it's held before it repeats. */
const DELAY_MS = 450;
/** How often it repeats after that. */
const EVERY_MS = 80;

export function holdRepeat(act: () => void): Attachment<HTMLElement> {
    return (el) => {
        let delay: ReturnType<typeof setTimeout> | undefined;
        let every: ReturnType<typeof setInterval> | undefined;

        function stop() {
            clearTimeout(delay);
            clearInterval(every);
            delay = every = undefined;
        }

        function down(e: PointerEvent) {
            if (e.button > 0) return;
            stop();
            act();
            delay = setTimeout(() => (every = setInterval(act, EVERY_MS)), DELAY_MS);
        }

        // a pointer's press has run already; a click from the keyboard hasn't (it has no detail)
        function click(e: MouseEvent) {
            if (e.detail === 0) act();
        }

        // a long press opens no menu over it
        function menu(e: Event) {
            e.preventDefault();
        }

        el.addEventListener("pointerdown", down);
        el.addEventListener("click", click);
        el.addEventListener("contextmenu", menu);
        for (const end of ["pointerup", "pointercancel", "pointerleave"]) {
            el.addEventListener(end, stop);
        }
        return () => {
            stop();
            el.removeEventListener("pointerdown", down);
            el.removeEventListener("click", click);
            el.removeEventListener("contextmenu", menu);
            for (const end of ["pointerup", "pointercancel", "pointerleave"]) {
                el.removeEventListener(end, stop);
            }
        };
    };
}
