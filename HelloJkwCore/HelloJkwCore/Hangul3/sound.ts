type Kind = "key" | "space" | "enter" | "backspace";
type Sounds = Record<Kind, AudioBuffer[]>;

const rate = 44100;

// 페이지를 다시 방문해도 같은 탭에서 음원과 오디오 장치를 재사용한다.
let context: AudioContext | undefined;
let sounds: Promise<Sounds> | undefined;

async function loadSounds(): Promise<Sounds> {
    const response = await fetch("/audio/hangul3/keystrokes.json");
    if (!response.ok) throw new Error("타건음 요청 실패 " + response.status);
    return readSounds(await response.text());
}

// 44.1 kHz 모노 PCM 16비트(리틀 엔디언)
export function readSounds(json: string): Sounds {
    const pack = JSON.parse(json);
    if (pack?.sampleRate !== rate) throw new Error("지원하지 않는 샘플링 주파수");

    function group(kind: Kind): AudioBuffer[] {
        const clips = pack.clips?.[kind];
        if (!Array.isArray(clips) || !clips.length || clips.length > 16) throw new Error(kind);
        return clips.map(encoded => {
            if (typeof encoded !== "string") throw new Error(kind);
            const bytes = atob(encoded);
            if (!bytes.length || bytes.length % 2 || bytes.length > rate * 2) throw new Error(kind);
            const buffer = new AudioBuffer({ sampleRate: rate, length: bytes.length / 2, numberOfChannels: 1 });
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) {
                const sample = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
                data[i] = (sample >= 32768 ? sample - 65536 : sample) / 32768;
            }
            return buffer;
        });
    }
    return { key: group("key"), backspace: group("backspace"), space: group("space"), enter: group("enter") };
}

export function bindSound(root: HTMLElement, input: HTMLInputElement) {
    const message = root.querySelector<HTMLElement>("#sound-message")!;
    if (!window.AudioContext || !window.AudioBuffer) {
        message.textContent = "이 브라우저에서는 타건음을 재생할 수 없습니다.";
        return;
    }

    // 음원 다운로드를 기다리지 않고 바로 입력을 받는다.
    const ready = (sounds ??= loadSounds()).catch(() => {
        sounds = undefined;
        message.textContent = "타건음을 불러오지 못했습니다.";
        return null;
    });

    let previous: AudioBuffer | undefined;
    async function play(kind: Kind) {
        try {
            // 실제 키 입력에서만 재생을 요청하고 브라우저의 기본 출력 경로를 사용한다.
            context ??= new AudioContext({ latencyHint: "interactive" });
            if (context.state === "suspended") await context.resume();
            const pack = await ready;
            if (!pack || context.state !== "running" || !input.isConnected || document.hidden) return;
            const clips = pack[kind];
            const index = Math.floor(Math.random() * clips.length);
            const clip = clips[index] === previous ? clips[(index + 1) % clips.length] : clips[index];
            const source = context.createBufferSource();
            source.buffer = clip;
            source.connect(context.destination);
            source.start();
            previous = clip;
            if (message.textContent) message.textContent = "";
        } catch {
            message.textContent = "타건음을 재생할 수 없습니다. 브라우저의 소리 설정을 확인해 주세요.";
        }
    }

    // 입력 처리 후 호출한다. 한 글자를 모아쳐도 각 물리 키에서 소리가 난다.
    input.addEventListener("keydown", event => {
        if (!event.isTrusted || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.key === "Backspace" || event.key === "Delete") void play("backspace");
        else if (event.key === "Enter") void play("enter");
        else if (event.defaultPrevented) void play(event.code === "Space" ? "space" : "key");
    });
}
