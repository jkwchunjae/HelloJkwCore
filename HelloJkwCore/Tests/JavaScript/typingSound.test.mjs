import assert from "node:assert/strict";
import { test } from "node:test";
import { readSounds } from "../../HelloJkwCore/wwwroot/js/hangul3/sound.js";

// 실제 음원 없이 부호와 바이트 순서를 검증한다.
const pcm = Buffer.from([0, 128, 0, 0, 255, 127]).toString("base64");
const clips = { key: [pcm, pcm], backspace: [pcm], space: [pcm], enter: [pcm] };

function read(overrides = {}, sampleRate = 44100) {
    return readSounds(JSON.stringify({ sampleRate, clips: { ...clips, ...overrides } }));
}

test("타건음 파일을 키별로 분리해 모노 PCM으로 복원한다", t => {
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

    const sounds = read();
    assert.equal(sounds.key.length, 2);
    assert.deepEqual([...sounds.key[0].data], [-1, 0, 32767 / 32768]);
    assert.throws(() => read({}, 48000));
    assert.throws(() => read({ key: [] }));
    assert.throws(() => read({ backspace: ["AA=="] }));
    assert.throws(() => read({ space: undefined }));
    assert.throws(() => read({ enter: Array(17).fill(pcm) }));
});
