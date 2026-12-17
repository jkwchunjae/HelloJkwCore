import assert from "node:assert/strict";
import { test } from "node:test";
import { Composer, keysForCharacter } from "../../HelloJkwCore/wwwroot/js/hangul3/composer.js";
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
