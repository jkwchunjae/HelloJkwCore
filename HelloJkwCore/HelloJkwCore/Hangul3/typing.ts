import { bindInput } from "./input.js";
import type { Layout } from "./keyboard.js";

export function initialize(root: HTMLElement) {
    const input = root.querySelector("input")!;
    const layout = root.querySelector<HTMLSelectElement>("#typing-layout")!;
    const image = root.querySelector("img")!;
    const commit = bindInput(input, {
        layout: () => layout.value as Layout,
        target: () => "",
        changed: () => {},
    });

    layout.addEventListener("change", () => {
        commit();
        image.src = layout.value === "390"
            ? "/images/hangul3/세벌식_390.webp"
            : "/images/hangul3/세벌식_최종_391.webp";
        image.alt = layout.selectedOptions[0].text + " 자판";
        input.focus();
    });
    input.focus();
}
