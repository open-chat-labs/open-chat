// How far each of a swap's on-chain steps got (WalletSwap's progress).
import type { TimelineState } from './components/ProgressTimeline.svelte';

/** Step `k`'s state while the swap is at step `reached`: a swap that failed stopped at the step it had reached. */
export function swapStepState(k: number, reached: number, swap: 'running' | 'done' | 'failed'): TimelineState {
  if (swap === 'done' || k < reached) return 'done';
  if (k > reached) return 'todo';
  return swap === 'failed' ? 'failed' : 'active';
}
