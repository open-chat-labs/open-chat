// What a PIN asked for now would confirm, for the PIN sheet's chip ("Send **25 ICP** to Julian",
// native design notes §3.9 PIN sheet). The client asks for the PIN without saying what for
// (pinNumberResolverStore), so the screen that starts a transfer says it here while the transfer
// runs (`during`); a PIN asked for outside one shows no chip. It also says when that transfer has
// got past its PIN (`pastPin`), so the screen can wait for it before showing its progress.

/** The chip: its words with the amount in them (`text` has `amount` in it), and the token's face. */
export type PinChip = {
    text: string;
    amount: string;
    token: { symbol: string; mark: string; grad: string; logo?: string };
};

class PinAction {
    #chip = $state.raw<PinChip>();
    #pastPin = $state(false);

    /** The chip for the PIN being asked for, if a screen has said what it's for. */
    get chip(): PinChip | undefined {
        return this.#chip;
    }

    /**
     * Whether the transfer running has got past its PIN: the PIN sheet has answered the prompt, or
     * none is asked for (no PIN set as it started). The client may do other work first (refresh a
     * balance, load the chat), so the PIN isn't always asked for at once.
     */
    get pastPin(): boolean {
        return this.#pastPin;
    }

    /**
     * Runs `transfer` with `chip` saying what a PIN it asks for would confirm. `pinRequired`: whether
     * the user has a PIN (pinNumberRequiredStore; unknown counts as yes), so one will be asked for.
     */
    async during<T>(chip: PinChip, transfer: () => Promise<T>, pinRequired = true): Promise<T> {
        this.#chip = chip;
        this.#pastPin = !pinRequired;
        try {
            return await transfer();
        } finally {
            if (this.#chip === chip) {
                this.#chip = undefined;
                this.#pastPin = false;
            }
        }
    }

    /** The PIN sheet has answered the prompt with a PIN: the transfer running is past it. */
    answered(): void {
        if (this.#chip !== undefined) this.#pastPin = true;
    }
}

export const pinAction = new PinAction();

/** The chip's words around its amount, so the amount can be bold. */
export function chipParts(chip: Pick<PinChip, "text" | "amount">): [string, string, string] {
    const at = chip.text.indexOf(chip.amount);
    if (at < 0 || chip.amount === "") return [chip.text, "", ""];
    return [chip.text.slice(0, at), chip.amount, chip.text.slice(at + chip.amount.length)];
}
