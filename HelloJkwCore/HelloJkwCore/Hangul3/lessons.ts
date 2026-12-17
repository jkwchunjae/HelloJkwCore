import type { Part } from "./keyboard.js";

export interface Lesson {
    topic: string;
    goal: string;
    sentence: string;
    order?: Part[];
}

export const lessons: Lesson[] = [
    {
        topic: "기본 자리",
        goal: "‘나비’와 ‘바다’에서 오른손 초성과 왼손 모음을 번갈아 쳐 보세요.",
        sentence: "나비가 바다 위로 날아요.",
    },
    {
        topic: "기본 자리",
        goal: "‘아기’와 ‘오이’에서 같은 초성 ㅇ에 다른 모음을 붙여 보세요.",
        sentence: "아기가 오이를 먹어요.",
    },
    {
        topic: "기본 자리",
        goal: "‘마루’와 ‘나무’에서 ㅏ와 ㅜ를 번갈아 쳐 보세요.",
        sentence: "마루에 나무 의자가 있어요.",
    },
    {
        topic: "기본 받침",
        goal: "‘산’과 ‘눈’에서 끝소리 ㄴ을 왼손으로 눌러 보세요.",
        sentence: "산에 하얀 눈이 내려요.",
    },
    {
        topic: "기본 받침",
        goal: "‘달’과 ‘별’에서 모음이 바뀌어도 같은 ㄹ 받침을 찾아보세요.",
        sentence: "둥근 달 옆에 별이 떠요.",
    },
    {
        topic: "기본 받침",
        goal: "‘강’과 ‘곰’에서 받침 ㅇ과 ㅁ을 구별해 보세요.",
        sentence: "강을 건넌 곰이 동굴로 가요.",
    },
    {
        topic: "된소리",
        goal: "‘까치’와 ‘꼬리’에서 초성 ㄱ을 두 번 눌러 ㄲ을 만드세요.",
        sentence: "까치가 긴 꼬리를 흔들어요.",
    },
    {
        topic: "된소리",
        goal: "‘따뜻한’과 ‘떡’에서 초성 ㄷ을 두 번씩 눌러 보세요.",
        sentence: "따뜻한 떡을 나눠 먹어요.",
    },
    {
        topic: "된소리",
        goal: "‘아빠’, ‘쪽지’, ‘써요’에서 ㅃ, ㅉ, ㅆ을 차례로 연습하세요.",
        sentence: "아빠가 쪽지를 써요.",
    },
    {
        topic: "겹모음",
        goal: "‘사과’와 ‘화분’에서 ㅗ에 ㅏ를 더해 ㅘ를 만드세요.",
        sentence: "사과 씨를 화분에 심어요.",
    },
    {
        topic: "겹모음",
        goal: "‘공원’과 ‘쥐’에서 ㅜ에 ㅓ와 ㅣ를 각각 더해 보세요.",
        sentence: "공원에서 다람쥐를 봤어요.",
    },
    {
        topic: "겹모음",
        goal: "‘왜’와 ‘외투’에서 ㅙ와 ㅚ의 두 번째 모음을 구별하세요.",
        sentence: "왜 벌써 외투를 입었나요?",
    },
    {
        topic: "겹받침",
        goal: "‘맑은’과 ‘읽어요’에서 ㄹ과 ㄱ을 이어 ㄺ을 만드세요.",
        sentence: "맑은 날 창가에서 책을 읽어요.",
    },
    {
        topic: "겹받침",
        goal: "‘값’과 ‘없어요’에서 ㅂ과 ㅅ을 이어 ㅄ을 만드세요.",
        sentence: "이 가게는 값이 싼 물건이 없어요.",
    },
    {
        topic: "겹받침",
        goal: "‘앉은’과 ‘많이’에서 ㄴ 뒤에 ㅈ과 ㅎ을 각각 붙여 보세요.",
        sentence: "벤치에 앉은 사람이 많이 보여요.",
    },
    {
        topic: "모아치기",
        order: ["vowel", "final", "initial"],
        goal: "‘한’과 ‘잔’을 중성 → 종성 → 초성 순서로 쳐 보세요.",
        sentence: "한 잔 더 마실까요?",
    },
    {
        topic: "모아치기",
        order: ["final", "vowel", "initial"],
        goal: "‘밤’과 ‘잠’에서 받침 ㅁ을 먼저 누르고 모음과 초성을 더해 보세요.",
        sentence: "깊은 밤 고양이가 잠을 자요.",
    },
    {
        topic: "모아치기",
        order: ["initial", "final", "vowel"],
        goal: "‘봄’과 ‘곰’에서 초성과 받침을 먼저 누른 뒤 ㅗ로 완성하세요.",
        sentence: "봄이 오면 곰이 깨어나요.",
    },
];
