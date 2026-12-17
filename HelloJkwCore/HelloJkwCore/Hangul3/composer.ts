import { keyFor, type Layout, type Part, type Stroke } from "./keyboard.js";

const initials = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const vowels = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const finals = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";

const pairs: Record<Part, Record<string, string>> = {
    initial: { ㄱㄱ: "ㄲ", ㄷㄷ: "ㄸ", ㅂㅂ: "ㅃ", ㅅㅅ: "ㅆ", ㅈㅈ: "ㅉ" },
    vowel: { ㅗㅏ: "ㅘ", ㅗㅐ: "ㅙ", ㅗㅣ: "ㅚ", ㅜㅓ: "ㅝ", ㅜㅔ: "ㅞ", ㅜㅣ: "ㅟ", ㅡㅣ: "ㅢ" },
    final: {
        ㄱㄱ: "ㄲ", ㄱㅅ: "ㄳ", ㄴㅈ: "ㄵ", ㄴㅎ: "ㄶ", ㄹㄱ: "ㄺ", ㄹㅁ: "ㄻ", ㄹㅂ: "ㄼ",
        ㄹㅅ: "ㄽ", ㄹㅌ: "ㄾ", ㄹㅍ: "ㄿ", ㄹㅎ: "ㅀ", ㅂㅅ: "ㅄ", ㅅㅅ: "ㅆ",
    },
};

type Syllable = Record<Part, string>;
const empty: Syllable = { initial: "", vowel: "", final: "" };

export class Composer {
    // 한 음절에 대해서만 키를 누를 때마다 조합 상태를 보관한다.
    private history: Syllable[] = [];

    get isSyllable(): boolean {
        const current = this.history.at(-1);
        return !!(current?.initial && current.vowel);
    }

    get text(): string {
        const { initial, vowel, final } = this.history.at(-1) ?? empty;
        if (!initial || !vowel) return initial + vowel + final;
        const index = (initials.indexOf(initial) * 21 + vowels.indexOf(vowel)) * 28 + finals.indexOf(final);
        return String.fromCharCode(0xac00 + index);
    }

    flush(): string {
        const text = this.text;
        this.history = [];
        return text;
    }

    backspace(): void {
        this.history.pop();
    }

    // 확정된 부분만 반환한다. 조합 중인 글자는 text로 읽는다.
    push({ part, value }: Stroke): string {
        if (part === "literal") return this.flush() + value;

        const current = this.history.at(-1) ?? empty;
        const previous = current[part];
        const combined = previous ? pairs[part][previous + value] : value;
        // '가가'는 두 음절로 나누고, 모음을 먼저 쳐도 연달아 누른 초성은 합친다.
        const repeatInitial = part === "initial" && previous && this.history.at(-2)?.initial === previous;
        if (!combined || repeatInitial) {
            const committed = this.flush();
            this.history.push({ ...empty, [part]: value });
            return committed;
        }
        this.history.push({ ...current, [part]: combined });
        return "";
    }
}

// 연습 힌트도 입력기와 같은 자판 및 겹자모 규칙을 사용한다.
export function keysForCharacter(layout: Layout, char: string, order: Part[] = ["initial", "vowel", "final"]): string[] {
    const offset = char.charCodeAt(0) - 0xac00;
    if (offset < 0 || offset >= 11172) {
        const key = keyFor(layout, "literal", char);
        return key ? [key] : [];
    }

    const parts = {
        initial: initials[Math.floor(offset / 588)],
        vowel: vowels[Math.floor(offset / 28) % 21],
        final: offset % 28 ? finals[offset % 28] : "",
    };
    return order.flatMap(part => {
        const value = parts[part];
        const pair = Object.keys(pairs[part]).find(pair => pairs[part][pair] === value);
        return [...(pair ?? value)].map(component => keyFor(layout, part, component)!);
    });
}
