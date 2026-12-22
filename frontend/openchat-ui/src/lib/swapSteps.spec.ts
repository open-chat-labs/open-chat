import { expect, test } from 'vitest';
import { swapStepState } from './swapSteps';

const states = (reached: number, swap: 'running' | 'done' | 'failed') => [0, 1, 2].map((k) => swapStepState(k, reached, swap));

// #11237 invariant 4
test('a swap that fails is marked failed at the step it reached, never at another', () => {
  expect(states(1, 'running')).toEqual(['done', 'active', 'todo']);
  expect(states(0, 'failed')).toEqual(['failed', 'todo', 'todo']);
  expect(states(1, 'failed')).toEqual(['done', 'failed', 'todo']);
  expect(states(3, 'done')).toEqual(['done', 'done', 'done']);
});
