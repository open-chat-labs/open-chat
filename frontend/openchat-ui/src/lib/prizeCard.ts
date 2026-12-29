// What a prize's card says of its time left (PrizeMessage).

/** Whether the card says "Ended". A winner's stays `claimed` once the prize is over, so having no time left says it too. */
export function prizeOver(state: string, endsIn: string): boolean {
  return state === 'ended' || endsIn === '';
}
