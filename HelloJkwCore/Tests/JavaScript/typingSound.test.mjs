import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { setImmediate } from "node:timers/promises";
import { bindSound, readSounds } from "../../HelloJkwCore/wwwroot/js/hangul3/sound.js";

// 실제 음원 없이 부호와 바이트 순서를 검증한다.
const pcm = Buffer.from([0, 128, 0, 0, 255, 127]).toString("base64");
const clips = { key: [pcm, pcm], backspace: [pcm], space: [pcm], enter: [pcm] };

function read(overrides = {}, sampleRate = 44100) {
    return readSounds(JSON.stringify({ sampleRate, clips: { ...clips, ...overrides } }));
}

function mockAudioBuffer(t) {
    globalThis.AudioBuffer = class {
        constructor({ numberOfChannels, length, sampleRate }) {
            assert.equal(numberOfChannels, 1);
            assert.equal(sampleRate, 44100);
            this.data = new Float32Array(length);
        }
        getChannelData(index) {
            assert.equal(index, 0);
            return this.data;
        }
    };
    t.after(() => { delete globalThis.AudioBuffer; });
}

test("타건음 파일을 키별로 분리해 모노 PCM으로 복원한다", t => {
    mockAudioBuffer(t);
    const sounds = read();
    assert.equal(sounds.key.length, 2);
    assert.deepEqual([...sounds.key[0].data], [-1, 0, 32767 / 32768]);
    assert.throws(() => read({}, 48000));
    assert.throws(() => read({ key: [] }));
    assert.throws(() => read({ backspace: ["AA=="] }));
    assert.throws(() => read({ space: undefined }));
    assert.throws(() => read({ enter: Array(17).fill(pcm) }));
});

test("타건음을 미리 불러오고 실제 키 입력에만 기본 출력으로 재생한다", async t => {
    mockAudioBuffer(t);
    const file = new URL("../../HelloJkwCore/wwwroot/audio/hangul3/keystrokes.json", import.meta.url);
    const json = await readFile(file, "utf8");
    const clips = readSounds(json);
    assert.deepEqual(Object.values(clips).map(group => group.length), [5, 3, 1, 1]);

    const started = [];
    let context;
    class AudioContext {
        state = "running";
        destination = {};
        constructor() { context = this; }
        createBufferSource() {
            return {
                connect(node) { assert.equal(node, context.destination); },
                start() { started.push(this.buffer); },
            };
        }
        async resume() { throw new Error("오디오 재생 차단"); }
    }

    const pending = Promise.withResolvers();
    const fetch = t.mock.method(globalThis, "fetch", () => pending.promise);
    globalThis.AudioContext = AudioContext;
    globalThis.window = { AudioContext, AudioBuffer: globalThis.AudioBuffer };
    globalThis.document = { hidden: false };
    t.after(() => {
        delete globalThis.AudioContext;
        delete globalThis.window;
        delete globalThis.document;
    });

    let keydown;
    const message = { textContent: "" };
    const input = {
        isConnected: true,
        addEventListener(name, callback) { if (name === "keydown") keydown = callback; },
    };
    const press = (code, extra) => keydown({ code, key: code, defaultPrevented: true, isTrusted: true, ...extra });
    bindSound({ querySelector: () => message }, input);
    assert.equal(fetch.mock.calls[0].arguments[0], "/audio/hangul3/keystrokes.json");
    press("KeyF", { isTrusted: false });
    press("KeyS", { ctrlKey: true });
    assert.equal(context, undefined);

    press("KeyF");
    assert.equal(started.length, 0);
    pending.resolve(new Response(json));
    await setImmediate();
    for (const code of ["KeyS", "KeyM", "Space", "Enter", "Backspace", "Delete"]) press(code);
    await setImmediate();
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(started.length, 7);
    assert.notEqual(started[0], started[1]);
    assert.notEqual(started[5], started[6]);
    for (const [i, kind] of ["key", "key", "key", "space", "enter", "backspace", "backspace"].entries()) {
        assert.ok(clips[kind].some(clip => clip.data.length === started[i].data.length));
    }

    context.state = "suspended";
    press("KeyK");
    await setImmediate();
    assert.equal(started.length, 7);
    assert.match(message.textContent, /재생할 수 없습니다/);
});
