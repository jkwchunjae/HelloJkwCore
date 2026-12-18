type Kind = "key" | "space" | "enter" | "backspace";
type Sounds = Record<Kind, AudioBuffer[]>;

const rate = 44100;
const modeKey = "hangul3.sound.mode";
const packKey = "hangul3.sound.pack";
const maxBytes = 1024 * 1024;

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

// 개인 타건음은 44.1 kHz 모노 PCM 16비트(리틀 엔디언)를 Base64로 담는다.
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
    const load = root.querySelector<HTMLButtonElement>("#sound-import")!;
    const remove = root.querySelector<HTMLButtonElement>("#sound-remove")!;
    const file = root.querySelector<HTMLInputElement>("#sound-file")!;
    const message = root.querySelector<HTMLElement>("#sound-message")!;
    const customOption = mode.querySelector<HTMLOptionElement>('[value="custom"]')!;
    if (!window.AudioContext || !window.AudioBuffer) {
        mode.value = "off";
        mode.disabled = true;
        load.hidden = true;
        return;
    }

    const basic = basicSounds();
    let custom: Sounds | undefined;
    let previous: AudioBuffer | undefined;

    function sound(kind: Kind) {
        if (mode.value === "off") return;
        const clips = (mode.value === "custom" && custom ? custom : basic)[kind];
        const index = Math.floor(Math.random() * clips.length);
        const clip = clips[index] === previous ? clips[(index + 1) % clips.length] : clips[index];
        try {
            play(clip);
            previous = clip;
        } catch {
            mode.value = "off";
            message.textContent = "타건음을 재생할 수 없습니다. 브라우저의 소리 설정을 확인해 주세요.";
        }
    }

    function setCustom(sounds: Sounds | undefined) {
        custom = sounds;
        previous = undefined;
        customOption.hidden = remove.hidden = !sounds;
    }

    try {
        const saved = localStorage.getItem(modeKey);
        if (saved === "off") mode.value = "off";
        const pack = localStorage.getItem(packKey);
        if (pack) {
            setCustom(readSounds(pack));
            if (saved === "custom") mode.value = saved;
        }
    } catch { /* 저장소가 차단되어도 현재 페이지에서 재생한다. */ }

    function preview() {
        try { localStorage.setItem(modeKey, mode.value); } catch { /* 현재 페이지만 적용 */ }
        sound("key");
        input.focus();
    }

    mode.addEventListener("change", () => {
        message.textContent = "";
        preview();
    });
    load.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
        const selected = file.files?.[0];
        if (!selected) return;
        file.value = "";
        let json: string;
        try {
            if (selected.size > maxBytes) throw new Error("파일 크기 초과");
            json = await selected.text();
            setCustom(readSounds(json));
        } catch {
            message.textContent = "타건음 파일을 읽을 수 없습니다. 1MB 이하의 타건음 JSON 파일을 선택해 주세요.";
            input.focus();
            return;
        }
        mode.value = "custom";
        try {
            localStorage.setItem(packKey, json);
            message.textContent = "개인 타건음을 이 브라우저에 저장했습니다.";
        } catch {
            message.textContent = "브라우저에 저장할 수 없어 현재 페이지에서만 사용합니다.";
        }
        preview();
    });
    remove.addEventListener("click", () => {
        setCustom(undefined);
        if (mode.value === "custom") mode.value = "basic";
        try {
            localStorage.removeItem(packKey);
            message.textContent = "이 브라우저에서 개인 타건음을 삭제했습니다.";
        } catch {
            message.textContent = "현재 페이지에서만 개인 타건음을 해제했습니다.";
        }
        preview();
    });

    // 입력 처리 후 호출한다. 한 글자를 모아쳐도 각 물리 키에서 소리가 난다.
    input.addEventListener("keydown", event => {
        if (event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.key === "Backspace" || event.key === "Delete") sound("backspace");
        else if (event.key === "Enter") sound("enter");
        else if (event.defaultPrevented) sound(event.code === "Space" ? "space" : "key");
    });
}
