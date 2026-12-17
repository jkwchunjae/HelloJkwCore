export type Layout = "390" | "391";
export type Part = "initial" | "vowel" | "final";
export type Stroke = { part: Part | "literal"; value: string };

function keys(part: Stroke["part"], inputs: string, values: string) {
    if (inputs.length !== values.length) throw new Error("자판 배열 길이가 다릅니다.");
    return Object.fromEntries([...inputs].map((key, i) => [key, { part, value: values[i] }]));
}

const common = {
    ...keys("initial", "0yuiophjkl;'nm", "ㅋㄹㄷㅁㅊㅍㄴㅇㄱㅈㅂㅌㅅㅎ"),
    ...keys("vowel", "456789ertdfgcvb/", "ㅛㅠㅑㅖㅢㅜㅕㅐㅓㅣㅏㅡㅔㅗㅜㅗ"),
    ...keys("final", "123qwQWasASzxZX", "ㅎㅆㅂㅅㄹㅍㅌㅇㄴㄷㄶㅁㄱㅊㅄ"),
    ...keys("literal", " ,.+", " ,.+"),
};

const layouts: Record<Layout, Record<string, Stroke>> = {
    "390": {
        ...common,
        ...keys("vowel", "R", "ㅒ"),
        ...keys("final", "!EDFCV", "ㅈㅋㄺㄲㄻㅀ"),
        ...keys("literal", "`-=~@#$%^&*()_[]\\{}|:\"", "`-=~@#$%^&*()_[]\\{}|:\""),
        ...keys("literal", "TYUIOPGHJKLBNM<>?", ";<789>/'456!0123?"),
    },
    "391": {
        ...common,
        ...keys("vowel", "G", "ㅒ"),
        ...keys("final", "!@#$%ERTDFCV", "ㄲㄺㅈㄿㄾㄵㅀㄽㄼㄻㅋㄳ"),
        ...keys("literal", "`-=~^&*()_[]\\{}|", "*)>※=“”'~;(<:%/\\"),
        ...keys("literal", "YUIOPHJKL:\"BNM<>?", "5678901234·?-\",.!"),
    },
};

const punctuation: Record<string, string> = {
    Backquote: "`~", Minus: "-_", Equal: "=+", BracketLeft: "[{", BracketRight: "]}",
    Backslash: "\\|", Semicolon: ";:", Quote: "'\"", Comma: ",<", Period: ".>", Slash: "/?",
    Space: "  ",
};

// 운영체제의 한/영 상태나 Caps Lock 대신 물리 키 위치와 Shift를 사용한다.
export function physicalKey(code: string, shift: boolean): string | undefined {
    if (/^Key[A-Z]$/.test(code)) return shift ? code[3] : code[3].toLowerCase();
    if (/^Digit[0-9]$/.test(code)) return shift ? ")!@#$%^&*("[Number(code[5])] : code[5];
    return punctuation[code]?.[Number(shift)];
}

export function lookup(layout: Layout, key: string): Stroke | undefined {
    return layouts[layout][key];
}

export function keyFor(layout: Layout, part: Stroke["part"], value: string): string | undefined {
    return Object.keys(layouts[layout]).find(key => {
        const stroke = layouts[layout][key];
        return stroke.part === part && stroke.value === value;
    });
}
