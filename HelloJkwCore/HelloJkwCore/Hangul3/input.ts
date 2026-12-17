import { Composer } from "./composer.js";
import { lookup, physicalKey, type Layout } from "./keyboard.js";

export function bindInput(input: HTMLInputElement, layout: () => Layout) {
    const composer = new Composer();
    let start = 0;

    function commit() {
        composer.flush();
    }

    input.addEventListener("blur", commit);
    input.addEventListener("pointerdown", commit);
    input.addEventListener("input", commit);
    input.addEventListener("keydown", event => {
        if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
            commit();
            return;
        }
        const from = input.selectionStart!;
        const to = input.selectionEnd!;
        if (from !== to || from !== start + composer.text.length) commit();

        const key = physicalKey(event.code, event.shiftKey);
        const stroke = key && lookup(layout(), key);
        if (event.key === "Backspace" && composer.text) {
            composer.backspace();
            input.setRangeText(composer.text, start, to, "end");
        } else if (stroke) {
            if (!composer.text) start = from;
            const committed = composer.push(stroke);
            input.setRangeText(committed + composer.text, start, to, "end");
            start += committed.length;
        } else {
            // 이동, 선택, 확정된 글자 삭제 등은 브라우저가 처리한다.
            if (event.key !== "Shift") commit();
            return;
        }
        event.preventDefault();
        if (input.selectionEnd === input.value.length) input.scrollLeft = input.scrollWidth;
    });
    input.disabled = false;
    return commit;
}
