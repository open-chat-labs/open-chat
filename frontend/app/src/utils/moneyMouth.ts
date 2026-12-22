const ID = "tip-dollar";
const RISE_PX = 300;

/**
 * The money-mouth face that bounces up from a tip step's button: it grows and turns as it rises, and
 * fades out. One at a time, so another step starts it again. Drawn over everything, dialogs included.
 */
export function bounceMoneyMouth(from: Element): void {
    document.getElementById(ID)?.remove();

    const face = document.createElement("div");
    face.id = ID;
    face.ariaHidden = "true";
    face.textContent = "🤑";
    Object.assign(face.style, {
        position: "fixed",
        zIndex: "1000",
        pointerEvents: "none",
        fontSize: "5rem",
        lineHeight: "1.2",
    });
    document.body.appendChild(face);

    // centred on the button
    const button = from.getBoundingClientRect();
    face.style.left = `${button.left + (button.width - face.clientWidth) / 2}px`;
    face.style.top = `${button.top + (button.height - face.clientHeight) / 2}px`;

    face.animate(
        [
            { transform: "translateY(0) scale(0) rotate(0turn)", opacity: 1 },
            { transform: `translateY(-${RISE_PX}px) scale(2) rotate(2turn)`, opacity: 0 },
        ],
        // quadOut
        { duration: 800, easing: "cubic-bezier(0.5, 1, 0.89, 1)", fill: "forwards" },
    ).onfinish = () => face.remove();
}
