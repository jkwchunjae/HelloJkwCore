import { Composer } from "./composer.js";
import { lookup, physicalKey, type Layout, type Stroke } from "./keyboard.js";

interface InputOptions {
    layout(): Layout;
    target(): string;
    changed(composingAt: number | null): void;
    advance(): void;
}

export function bindInput(input: HTMLInputElement, options: InputOptions) {
    let composer = new Composer();
    let start = 0;
    const held = new Set<string>();
    let boundary: {
        start: number;
        previous: string;
        next: Composer;
        singleKey?: string;
    } | undefined;

    function resetChord() {
        held.clear();
        boundary = undefined;
    }

    function commit() {
        resetChord();
        composer.flush();
        options.changed(null);
    }

    function compose(code: string, stroke: Stroke): string {
        const target = options.target();
        if (target || stroke.part === "literal") {
            resetChord();
            const matched = composer.text === target[start] ? composer.flush() : "";
            return matched + composer.push(stroke);
        }

        // 키를 모두 뗀 뒤에도 한 타씩 입력한 받침은 앞 음절에 붙일 수 있다.
        // 겹쳐 누른 키만으로 새 음절이 만들어지면 그때 경계를 확정한다.
        // ㄲ처럼 같은 키를 연달아 치려면 첫 타를 반드시 떼야 한다.
        if (!held.size && boundary?.singleKey !== code) {
            boundary = composer.isSyllable
                ? { start, previous: composer.text, next: new Composer(), singleKey: code }
                : undefined;
        } else if (boundary) {
            boundary.singleKey = undefined;
        }
        held.add(code);
        if (boundary) {
            if (boundary.next.push(stroke)) {
                boundary = undefined;
            } else if (boundary.next.isSyllable) {
                const { start: previousStart, previous, next } = boundary;
                boundary = undefined;
                composer = next;
                start = previousStart;
                return previous;
            }
        }
        return composer.push(stroke);
    }

    input.addEventListener("blur", commit);
    input.addEventListener("pointerdown", commit);
    input.addEventListener("input", commit);
    input.addEventListener("keyup", event => held.delete(event.code));
    input.addEventListener("keydown", event => {
        if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
            commit();
            return;
        }
        // 공백을 삽입하기 전에 문장 완성을 확인한다. 길게 눌러도 다음 문장에 공백을 남기지 않는다.
        if (event.key === "Enter" || event.code === "Space" || event.key === " ") {
            const target = options.target();
            if (target && (event.repeat || input.value === target)) {
                event.preventDefault();
                if (!event.repeat) options.advance();
                return;
            }
        }
        const from = input.selectionStart!;
        const to = input.selectionEnd!;
        if (from !== to || from !== start + composer.text.length) {
            resetChord();
            composer.flush();
        }

        const key = physicalKey(event.code, event.shiftKey);
        const stroke = key && lookup(options.layout(), key);
        if (event.key === "Backspace" && composer.text) {
            resetChord();
            composer.backspace();
            input.setRangeText(composer.text, start, to, "end");
        } else if (stroke) {
            if (event.repeat && held.has(event.code)) {
                event.preventDefault();
                return;
            }
            if (!composer.text) start = from;
            const committed = compose(event.code, stroke);
            input.setRangeText(committed + composer.text, start, to, "end");
            start += committed.length;
        } else {
            // 이동, 선택, 확정된 글자 삭제 등은 브라우저가 처리한다.
            if (event.key !== "Shift") commit();
            return;
        }
        event.preventDefault();
        if (input.selectionEnd === input.value.length) input.scrollLeft = input.scrollWidth;
        options.changed(composer.text ? start : null);
    });
    input.disabled = false;
    return commit;
}
