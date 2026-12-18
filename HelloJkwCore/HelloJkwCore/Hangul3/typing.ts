import { keysForCharacter } from "./composer.js";
import { bindInput } from "./input.js";
import type { Layout } from "./keyboard.js";
import { bindSound } from "./sound.js";
import { lessons } from "./lessons.js";

function keyLabel(key: string): string {
    if (key === " ") return "Space";
    if (key === "?") return "Shift + /";
    const digit = ")!@#$%^&*(".indexOf(key);
    if (digit >= 0) return "Shift + " + digit;
    return /^[A-Z]$/.test(key) ? "Shift + " + key : key.toUpperCase();
}

export function initialize(root: HTMLElement) {
    const input = root.querySelector<HTMLInputElement>('input[type="text"]')!;
    const layout = root.querySelector<HTMLSelectElement>("#typing-layout")!;
    const topic = root.querySelector<HTMLSelectElement>("#typing-topic")!;
    const image = root.querySelector("img")!;
    const sentence = root.querySelector<HTMLElement>("#sentence")!;
    const feedback = root.querySelector<HTMLElement>("#feedback")!;
    const previous = root.querySelector<HTMLButtonElement>("#previous")!;
    const next = root.querySelector<HTMLButtonElement>("#next")!;

    for (const name of new Set(lessons.map(lesson => lesson.topic))) {
        topic.add(new Option(name, name), topic.length - 1);
    }

    let list = lessons;
    let index = 0;
    let target = "";
    const currentLayout = () => layout.value as Layout;
    const commit = bindInput(input, { layout: currentLayout, target: () => target, changed: update });

    function update(composingAt: number | null) {
        if (!target) return;
        // 'ㅏㄴ'처럼 두 자모로 표시되는 미완성 음절도 한 칸으로 비교한다.
        const value = composingAt === null ? input.value
            : input.value.slice(0, composingAt + 1) + input.value.slice(input.selectionStart!);
        let first = -1;
        let errors = Math.max(0, value.length - target.length);
        for (let i = 0; i < target.length; i++) {
            const span = sentence.children[i];
            if (value[i] === target[i]) {
                span.className = "correct";
                continue;
            }
            if (first < 0) first = i;
            const wrong = i < value.length && i !== composingAt;
            if (wrong) errors++;
            span.className = wrong ? "wrong" : first === i ? "current" : "";
        }

        const complete = target === input.value;
        const last = index === list.length - 1;
        next.textContent = last ? "처음부터" : complete ? "다음 문장" : "건너뛰기";
        next.classList.toggle("ready", complete);
        if (complete) {
            feedback.textContent = last ? "마지막 문장 성공! Enter로 다시 시작하세요." : "정확해요! Enter로 다음 문장을 시작하세요.";
        } else if (first < 0) {
            feedback.textContent = "문장 끝에 더 입력한 글자를 지워 주세요.";
        } else {
            const char = target[first];
            const hint = keysForCharacter(currentLayout(), char, list[index].order);
            const label = char === " " ? "띄어쓰기" : char;
            feedback.textContent = (errors ? "오타 " + errors + "개 · " : "") + label + "  →  " + hint.map(keyLabel).join("  ");
        }
    }

    function show(position: number) {
        index = position;
        const lesson = list[index];
        target = lesson?.sentence ?? "";
        input.value = "";
        root.querySelector<HTMLElement>("#lesson")!.hidden = !lesson;
        root.querySelector<HTMLElement>("#actions")!.hidden = !lesson;
        root.querySelector<HTMLElement>("#lesson-tip")!.hidden = !lesson;
        root.querySelector<HTMLElement>("#free-tip")!.hidden = !!lesson;
        root.querySelector("#topic")!.textContent = lesson?.topic ?? "";
        root.querySelector("#goal")!.textContent = lesson?.goal ?? "";
        root.querySelector("#position")!.textContent = (index + 1) + " / " + list.length;
        previous.disabled = index === 0;
        feedback.textContent = "";
        sentence.replaceChildren(...[...target].map(char => {
            const span = document.createElement("span");
            span.textContent = char;
            return span;
        }));
        commit();
        input.focus();
    }

    layout.addEventListener("change", () => {
        commit();
        image.src = layout.value === "390"
            ? "/images/hangul3/세벌식_390.webp"
            : "/images/hangul3/세벌식_최종_391.webp";
        image.alt = layout.selectedOptions[0].text + " 자판";
        input.focus();
    });
    topic.addEventListener("change", () => {
        list = topic.value === "all" ? lessons : lessons.filter(lesson => lesson.topic === topic.value);
        show(0);
    });
    previous.addEventListener("click", () => show(index - 1));
    root.querySelector("#retry")!.addEventListener("click", () => show(index));
    next.addEventListener("click", () => show((index + 1) % list.length));
    input.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing && !event.repeat &&
            !event.ctrlKey && !event.metaKey && !event.altKey && target && input.value === target) {
            event.preventDefault();
            next.click();
        }
    });
    bindSound(root, input);
    show(0);
}
