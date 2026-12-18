import assert from "node:assert/strict";
import { test } from "node:test";
import { Composer, keysForCharacter } from "../../HelloJkwCore/wwwroot/js/hangul3/composer.js";
import { bindInput } from "../../HelloJkwCore/wwwroot/js/hangul3/input.js";
import { lessons } from "../../HelloJkwCore/wwwroot/js/hangul3/lessons.js";
import { lookup, physicalKey } from "../../HelloJkwCore/wwwroot/js/hangul3/keyboard.js";

function type(keys, layout = "390", composer = new Composer()) {
    let text = "";
    for (const key of keys) text += composer.push(lookup(layout, key));
    return text + composer.text;
}

for (const layout of ["390", "391"]) {
    test(layout + " 초중종성 순서에 관계없이 모아치기", () => {
        for (const order of ["mfs", "msf", "fms", "fsm", "smf", "sfm"]) {
            assert.equal(type(order, layout), "한");
            assert.equal(type(order + "gwk.", layout), "한글.");
        }
        assert.equal(type("kf kfkf.", layout), "가 가가.");
        assert.equal(type("kxf", layout), "각");
    });

    test(layout + " 현대 한글 11,172자를 실제 키로 조합", () => {
        const initials = "k kk h u uu y i ; ;; n nn j l ll o 0 ' p m".split(" ");
        const vowels = ("f r 6 " + (layout === "390" ? "R" : "G") + " t c e 7 v /f /r /d 4 b 9t 9c 9d 5 g 8 d").split(" ");
        const finals = " x xx xq s s! s1 A w wx wz w3 wq wW wQ w1 z 3 3q q 2 a ! Z E W Q 1".split(" ");
        if (layout === "391") {
            finals[5] = "s#";
            finals[22] = "#";
            finals[24] = "C";
        }
        let code = 0xac00;
        for (const initial of initials) {
            for (const vowel of vowels) {
                for (const final of finals) {
                    const expected = String.fromCharCode(code++);
                    for (const keys of [initial + vowel + final, initial + final + vowel,
                        vowel + initial + final, vowel + final + initial,
                        final + initial + vowel, final + vowel + initial]) {
                        assert.equal(type(keys, layout), expected, keys);
                    }
                }
            }
        }
        assert.equal(code, 0xd7a4);
    });
}

test("모아친 순서의 역순으로 한 타씩 지운다", () => {
    const composer = new Composer();
    assert.equal(type("fsm", "390", composer), "한");
    for (const expected of ["ㅏㄴ", "ㅏ", ""]) {
        composer.backspace();
        assert.equal(composer.text, expected);
    }
    assert.equal(type("kfwx", "390", composer), "갉");
    composer.backspace();
    assert.equal(composer.text, "갈");
    assert.equal(composer.flush(), "갈");
    assert.equal(type("kfD", "390", composer), "갉");
    composer.backspace();
    assert.equal(composer.text, "가");
});

test("물리 키 위치와 Shift로 자판을 구별한다", () => {
    assert.equal(physicalKey("KeyF", false), "f");
    assert.equal(physicalKey("Digit1", true), "!");
    assert.equal(physicalKey("Semicolon", true), ":");
    assert.equal(physicalKey("Tab", false), undefined);
    assert.equal(type("kf!", "390"), "갖");
    assert.equal(type("kf!", "391"), "갂");
});

test("두 자판의 글자별 힌트로 연습 문장을 끝까지 입력할 수 있다", () => {
    for (const layout of ["390", "391"]) {
        for (const { sentence } of lessons) {
            const keys = [...sentence].flatMap(char => keysForCharacter(layout, char));
            assert.equal(type(keys, layout), sentence);
        }
    }
});

function practiceInput(layout, target, advance = () => assert.fail("예상하지 않은 문장 이동")) {
    const listeners = {};
    const input = {
        value: "", selectionStart: 0, selectionEnd: 0,
        addEventListener(name, listener) { listeners[name] = listener; },
        setRangeText(text, start, end, mode) {
            assert.equal(mode, "end");
            this.value = this.value.slice(0, start) + text + this.value.slice(end);
            this.selectionStart = this.selectionEnd = start + text.length;
        },
        press(code, options = {}) {
            let handled = false;
            listeners.keydown({ key: code, code, shiftKey: false, ...options, preventDefault() { handled = true; } });
            return handled;
        },
        release(code) { listeners.keyup({ code }); },
        blur() { listeners.blur(); },
        chord(keys) {
            const codes = Array.from(keys, key => "Key" + key.toUpperCase());
            for (const code of codes) assert.ok(this.press(code));
            for (const code of codes.reverse()) this.release(code);
        },
    };
    bindInput(input, { layout: () => layout, target: () => target, changed() {}, advance });
    return input;
}

test("문장을 완성한 뒤 Space와 Enter는 한 번만 다음 문장으로 이동한다", () => {
    for (const code of ["Space", "Enter"]) {
        let count = 0;
        const input = practiceInput("390", "한 글", () => {
            count++;
            assert.equal(input.value, "한 글");
            input.setRangeText("", 0, input.value.length, "end");
        });
        input.chord("fsm");
        input.press("Space", { key: " " });
        assert.equal(input.value, "한 ");
        input.chord("kgw");
        assert.equal(input.press(code, { ctrlKey: true }), false);
        assert.equal(input.press(code, { isComposing: true }), false);
        assert.equal(count, 0);
        assert.ok(input.press(code));
        assert.ok(input.press(code, { repeat: true }));
        assert.equal(count, 1);
        assert.equal(input.value, "");
    }
});

test("오타가 있거나 자유 입력 중이면 Space는 공백을 입력한다", () => {
    for (const target of ["한", ""]) {
        const input = practiceInput("391", target);
        input.chord("kf");
        input.press("Space", { key: " " });
        assert.equal(input.value, "가 ");
    }
});

for (const layout of ["390", "391"]) {
    test(layout + " 자유 입력에서 키를 모두 뗀 뒤 모아친 글자를 앞 음절과 구별한다", () => {
        for (const [first, second, expected] of [
            ["fk", "kf", "가가"], ["kv", "fj", "고아"], ["kf", "sfh", "가난"],
            ["hf", "skf", "나간"], ["kf", "akf", "가강"], ["kfw", "xfk", "갈각"],
        ]) {
            const input = practiceInput(layout, "");
            input.chord(first);
            input.chord(second);
            assert.equal(input.value, expected);
        }
    });

    test(layout + " 한 타씩 누르거나 받침과 겹모음을 나중에 더해도 한 글자로 조합한다", () => {
        for (const [groups, expected] of [
            [["f", "s", "m"], "한"], [["k", "f", "s"], "간"], [["kf", "s"], "간"],
            [["kv", "f"], "과"], [["kv", "fx"], "곽"], [["kf", "wx"], "갉"],
            [["fk", "k"], "까"], [["kf", "s", "fh"], "간나"],
        ]) {
            const input = practiceInput(layout, "");
            for (const group of groups) input.chord(group);
            assert.equal(input.value, expected);
        }
    });

    test(layout + " 된소리와 쌍받침을 위해 같은 키를 떼고 다시 누른다", () => {
        for (const [groups, expected] of [
            [["fk", "k", "kf"], "가까"], [["kf", "q", "qdj"], "가있"],
            [["kfx", "xfk"], "각각"], [["kf", "x", "x"], "갂"],
        ]) {
            const input = practiceInput(layout, "");
            for (const group of groups) input.chord(group);
            assert.equal(input.value, expected);
        }
    });
}

test("모아치는 중에 한 키씩 떼도 남은 키가 연결되며 한 타씩 지울 수 있다", () => {
    const input = practiceInput("390", "");
    input.chord("kf");
    input.press("KeyS");
    assert.equal(input.value, "간");
    input.press("KeyS", { repeat: true });
    assert.equal(input.value, "간");
    input.press("KeyF");
    input.release("KeyS");
    input.press("KeyH");
    input.release("KeyF");
    input.release("KeyH");
    assert.equal(input.value, "가난");
    for (const expected of ["가ㅏㄴ", "가ㄴ", "가"]) {
        input.press("Backspace");
        assert.equal(input.value, expected);
    }
});

test("포커스를 잃거나 커서를 옮기면 이전 키와 이어서 조합하지 않는다", () => {
    const input = practiceInput("391", "");
    input.chord("kf");
    input.press("KeyS");
    input.blur();
    input.chord("fh");
    assert.equal(input.value, "간나");
    input.selectionStart = input.selectionEnd = 0;
    input.chord("kf");
    input.chord("sfh");
    assert.equal(input.value, "가난간나");
    input.press("KeyX");
    input.selectionStart = input.selectionEnd = input.value.length;
    input.chord("fk");
    assert.equal(input.value, "가난ㄱ간나가");
});

test("연습 중 다음 글자의 받침이 앞 글자에 붙지 않는다", () => {
    const input = practiceInput("390", "나간");
    for (const code of ["KeyH", "KeyF", "KeyS", "KeyF", "KeyK"]) assert.ok(input.press(code));
    assert.equal(input.value, "나간");
    assert.ok(input.press("Backspace"));
    assert.equal(input.value, "나ㅏㄴ");
    assert.ok(input.press("KeyK"));
    assert.equal(input.value, "나간");
    assert.equal(input.press("KeyA", { ctrlKey: true }), false);
    assert.equal(input.press("Tab"), false);
    input.selectionStart = 0;
    for (const code of ["KeyF", "KeyS", "KeyM"]) input.press(code);
    assert.equal(input.value, "한");
});

test("문장별 힌트와 모아치기 순서대로 물리 키를 눌러 문장을 완성한다", () => {
    const codes = [
        ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", letter => "Key" + letter),
        ...Array.from("0123456789", digit => "Digit" + digit),
        "Space", "Period", "Comma", "Slash", "Semicolon", "Quote",
    ];
    const events = new Map();
    for (const code of codes) {
        for (const shiftKey of [true, false]) events.set(physicalKey(code, shiftKey), { code, shiftKey });
    }
    for (const layout of ["390", "391"]) {
        for (const { sentence, order } of lessons) {
            const input = practiceInput(layout, sentence);
            for (const char of sentence) {
                for (const key of keysForCharacter(layout, char, order)) {
                    const { code, shiftKey } = events.get(key);
                    assert.ok(input.press(code, { shiftKey }));
                }
            }
            assert.equal(input.value, sentence);
        }
    }
});
