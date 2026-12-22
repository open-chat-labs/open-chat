// What PinBoxes makes of what was typed, pasted or autofilled into it. Pure.

export const PIN_LENGTH = 6;

export interface TypedPin {
  /** The digits (0-9) in what was typed, in order, at most `length` of them. */
  digits: string;
  /** All `length` are there. */
  complete: boolean;
}

export function typedPin(raw: string, length: number = PIN_LENGTH): TypedPin {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, length);
  return { digits, complete: digits.length === length };
}
