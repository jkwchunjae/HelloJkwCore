type Kind = "key" | "space" | "enter" | "backspace";
type Sounds = Record<Kind, AudioBuffer[]>;

const rate = 44100;
const modeKey = "hangul3.sound.mode";

// 페이지를 다시 방문해도 한 탭에서 오디오 출력 장치는 하나만 사용한다.
let context: AudioContext | undefined;

function click(frequency: number): AudioBuffer {
    const buffer = new AudioBuffer({ sampleRate: rate, length: Math.round(rate * 0.09), numberOfChannels: 1 });
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        const phase = 2 * Math.PI * frequency * t;
        const attack = (Math.random() - 0.5) * Math.exp(-550 * t);
        const body = (Math.sin(phase) + 0.4 * Math.sin(phase * 2.7)) * Math.exp(-115 * t);
        data[i] = 0.18 * attack + 0.065 * body;
    }
    return buffer;
}

function basicSounds(): Sounds {
    return {
        key: [click(735), click(785), click(820)],
        space: [click(330)],
        enter: [click(425)],
        backspace: [click(570)],
    };
}

function play(clip: AudioBuffer) {
    context ??= new AudioContext({ latencyHint: "interactive" });
    if (context.state === "suspended") void context.resume().catch(() => {});
    const source = context.createBufferSource();
    source.buffer = clip;
    source.connect(context.destination);
    source.start();
}

export function bindSound(root: HTMLElement, input: HTMLInputElement) {
    const mode = root.querySelector<HTMLSelectElement>("#typing-sound")!;
    if (!window.AudioContext || !window.AudioBuffer) {
        mode.value = "off";
        mode.disabled = true;
        return;
    }

    const basic = basicSounds();
    let previous: AudioBuffer | undefined;

    function sound(kind: Kind) {
        if (mode.value === "off") return;
        const clips = basic[kind];
        const index = Math.floor(Math.random() * clips.length);
        const clip = clips[index] === previous ? clips[(index + 1) % clips.length] : clips[index];
        try {
            play(clip);
            previous = clip;
        } catch {
            mode.value = "off";
        }
    }

    try {
        if (localStorage.getItem(modeKey) === "off") mode.value = "off";
    } catch { /* 저장소가 차단되어도 현재 페이지에서 재생한다. */ }

    mode.addEventListener("change", () => {
        try { localStorage.setItem(modeKey, mode.value); } catch { /* 현재 페이지만 적용 */ }
        sound("key");
        input.focus();
    });

    // 입력 처리 후 호출한다. 한 글자를 모아쳐도 각 물리 키에서 소리가 난다.
    input.addEventListener("keydown", event => {
        if (event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.key === "Backspace" || event.key === "Delete") sound("backspace");
        else if (event.key === "Enter") sound("enter");
        else if (event.defaultPrevented) sound(event.code === "Space" ? "space" : "key");
    });
}
