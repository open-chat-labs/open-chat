import { describe, expect, test } from 'vitest';
import { MediaPress, PRESS_SLOP } from './mediaPress';

const pressed = (x = 100, y = 100): MediaPress => {
  const press = new MediaPress();
  press.down({ x, y });
  return press;
};

describe('MediaPress', () => {
  test('a press that jitters by up to the slop is a click', () => {
    const press = pressed();
    expect(press.resting({ x: 103, y: 98 })).toBe(true);
    expect(press.click({ x: 100 + PRESS_SLOP, y: 100 })).toBe(true);
  });

  test('a drag is not a click, even one that comes back to where it started', () => {
    const press = pressed();
    expect(press.resting({ x: 140, y: 100 })).toBe(false);
    expect(press.click({ x: 100, y: 100 })).toBe(false);
  });

  test('a drag whose moves never arrived is not a click', () => {
    expect(pressed().click({ x: 140, y: 100 })).toBe(false);
  });

  test('after a click, movement is measured from the click and adds up', () => {
    const press = pressed();
    press.click({ x: 103, y: 100 });
    expect(press.resting({ x: 103, y: 100 })).toBe(true);
    expect(press.resting({ x: 106, y: 100 })).toBe(true);
    expect(press.resting({ x: 108, y: 100 })).toBe(false);
    expect(press.resting({ x: 103, y: 100 })).toBe(false);
  });

  test('with no press, or once cleared, any movement counts and a click is not one of its own', () => {
    expect(new MediaPress().resting({ x: 0, y: 0 })).toBe(false);
    const press = pressed();
    press.clear();
    expect(press.resting({ x: 100, y: 100 })).toBe(false);
    expect(press.click({ x: 100, y: 100 })).toBe(false);
  });
});
