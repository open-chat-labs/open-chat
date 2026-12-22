import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bounceMoneyMouth } from "./moneyMouth";

const faces = () =>
    [...document.body.querySelectorAll("div")].filter((d) => d.textContent === "🤑");
let animations: { onfinish?: () => void }[];

beforeEach(() => {
    animations = [];
    // jsdom has no animations
    Element.prototype.animate = vi.fn(() => {
        const animation = {};
        animations.push(animation);
        return animation as Animation;
    });
});

afterEach(() => {
    Reflect.deleteProperty(Element.prototype, "animate");
    document.body.replaceChildren();
});

// #11237 invariant 12
test("a tip step sends up one money-mouth face, which can't be clicked and goes when it's done", () => {
    const button = document.body.appendChild(document.createElement("button"));
    bounceMoneyMouth(button);
    bounceMoneyMouth(button);
    expect(faces()).toHaveLength(1);
    expect(faces()[0].style.pointerEvents).toBe("none");
    animations[1].onfinish?.();
    expect(faces()).toHaveLength(0);
});
