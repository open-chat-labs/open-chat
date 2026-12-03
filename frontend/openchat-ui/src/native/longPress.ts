// Long-press on rows (native design notes §1 Structure 5: chats, channels, communities, messages): held 450ms without
// moving more than 10px, or a context menu (a right click; Android's own long-press), opens the row's menu with a
// light haptic, and the click that ends that press doesn't also open the row. LongPressGesture (lib/longPressGesture)
// is the decision, timers only; `use:longPress` wires it to a row.
import type { ActionReturn } from 'svelte/action';
import { LongPressGesture } from '../lib/longPressGesture';
import { haptic } from './haptics';

export { LONG_PRESS_MS, LongPressGesture, MOVE_TOLERANCE } from '../lib/longPressGesture';

/** `use:longPress={(row) => …}`: a long-press or a context menu on the element calls back with it, after a light
 *  haptic. The element gets no text selection or iOS callout, which a long-press would otherwise start. */
export function longPress(node: HTMLElement, onLongPress: (node: HTMLElement) => void): ActionReturn<(node: HTMLElement) => void> {
  let handler = onLongPress;
  const gesture = new LongPressGesture(() => {
    haptic('light');
    handler(node);
  });
  node.style.setProperty('-webkit-touch-callout', 'none');
  node.style.setProperty('user-select', 'none');
  node.style.setProperty('-webkit-user-select', 'none');

  const down = (e: PointerEvent) => {
    if (e.button === 0) gesture.down(e.clientX, e.clientY);
  };
  const move = (e: PointerEvent) => gesture.move(e.clientX, e.clientY);
  const up = () => gesture.up();
  const menu = (e: MouseEvent) => {
    e.preventDefault();
    gesture.contextMenu();
  };
  const click = (e: MouseEvent) => {
    if (!gesture.takeClick()) return;
    e.preventDefault();
    e.stopPropagation();
  };

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  node.addEventListener('contextmenu', menu);
  node.addEventListener('click', click, true);
  return {
    update(next) {
      handler = next;
    },
    destroy() {
      gesture.dispose();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('contextmenu', menu);
      node.removeEventListener('click', click, true);
    },
  };
}
