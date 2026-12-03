export interface TeeterLetterSpec {
  id: string;
  char: string;
  shelf: 1 | 2;
  colorClasses: string;
  wobbleA: string;
  wobbleB: string;
  wobbleDur: string;
}

export type MascotStateKey = 'idle' | 'poke' | 'fever';

export interface MascotStateConfig {
  src: string;
  label: string;
  badgeClass: string;
  alt: string;
}

export interface WorkItem {
  index: string;
  kicker: string;
  title: string;
  motion: 'a' | 'b';
  cursorLabel: string;
  headerBgClass: string;
  headerTextClass: string;
  dotClass: string;
  staggered?: boolean;
  sticker?: string;
  kind: 'cover' | 'poster';
  bgHex: string;
  imageSrc?: string;
  imageAlt?: string;
  posterNum?: string;
  posterTextClass?: string;
  year: string;
  role: string;
  stack: string[];
  summary: string;
}

export const TEETER_LETTERS: TeeterLetterSpec[] = [
  // Shelf 1 (S I G N A L)
  {
    id: 's1-0',
    char: 'S',
    shelf: 1,
    colorClasses: 'bg-[#161412] text-[#FFC700] border-[3px] border-[#161412]',
    wobbleA: '-7deg',
    wobbleB: '5deg',
    wobbleDur: '1.9s',
  },
  {
    id: 's1-1',
    char: 'I',
    shelf: 1,
    colorClasses: 'bg-[#FF4D2D] text-[#FFFDFB] border-[3px] border-[#161412]',
    wobbleA: '6deg',
    wobbleB: '-4deg',
    wobbleDur: '2.3s',
  },
  {
    id: 's1-2',
    char: 'G',
    shelf: 1,
    colorClasses: 'bg-[#FFC700] text-[#161412] border-[3px] border-[#161412]',
    wobbleA: '-5deg',
    wobbleB: '7deg',
    wobbleDur: '1.7s',
  },
  {
    id: 's1-3',
    char: 'N',
    shelf: 1,
    colorClasses: 'bg-[#F7EFEA] text-[#161412] border-[3px] border-[#161412]',
    wobbleA: '5deg',
    wobbleB: '-6deg',
    wobbleDur: '2.1s',
  },
  {
    id: 's1-4',
    char: 'A',
    shelf: 1,
    colorClasses: 'bg-[#FFFDFB] text-[#161412] border-[3px] border-[#161412]',
    wobbleA: '-8deg',
    wobbleB: '4deg',
    wobbleDur: '1.8s',
  },
  {
    id: 's1-5',
    char: 'L',
    shelf: 1,
    colorClasses: 'bg-[#161412] text-[#FFFDFB] border-[3px] border-[#161412]',
    wobbleA: '7deg',
    wobbleB: '-5deg',
    wobbleDur: '2.4s',
  },
  // Shelf 2 (P O P 2 6 !)
  {
    id: 's2-0',
    char: 'P',
    shelf: 2,
    colorClasses: 'bg-[#FFC700] text-[#161412] border-[3px] border-[#161412]',
    wobbleA: '6deg',
    wobbleB: '-7deg',
    wobbleDur: '2.0s',
  },
  {
    id: 's2-1',
    char: 'O',
    shelf: 2,
    colorClasses: 'bg-[#161412] text-[#FFC700] border-[3px] border-[#161412]',
    wobbleA: '-6deg',
    wobbleB: '8deg',
    wobbleDur: '1.6s',
  },
  {
    id: 's2-2',
    char: 'P',
    shelf: 2,
    colorClasses: 'bg-[#FF4D2D] text-[#FFFDFB] border-[3px] border-[#161412]',
    wobbleA: '8deg',
    wobbleB: '-4deg',
    wobbleDur: '2.2s',
  },
  {
    id: 's2-3',
    char: '2',
    shelf: 2,
    colorClasses: 'bg-[#FFFDFB] text-[#161412] border-[3px] border-[#161412]',
    wobbleA: '-5deg',
    wobbleB: '6deg',
    wobbleDur: '1.95s',
  },
  {
    id: 's2-4',
    char: '6',
    shelf: 2,
    colorClasses: 'bg-[#FFC700] text-[#161412] border-[3px] border-[#161412]',
    wobbleA: '7deg',
    wobbleB: '-6deg',
    wobbleDur: '2.15s',
  },
  {
    id: 's2-5',
    char: '!',
    shelf: 2,
    colorClasses: 'bg-[#FF4D2D] text-[#FFC700] border-[3px] border-[#161412]',
    wobbleA: '-9deg',
    wobbleB: '7deg',
    wobbleDur: '1.5s',
  },
];

export const MASCOT_STATES: Record<MascotStateKey, MascotStateConfig> = {
  idle: {
    src: 'https://lh3.googleusercontent.com/aida/ALJJyrDViT1Z2DF11H01iZXwxkYFUIKo2ZqIRYUT2gt-90ZDMKPZtbAi8jtf5NZ4Hiye61_7NLBK4K9PSokE5_6QaJodAoBWNeiO3mWmlLjGEnO0ZdQmbRE-U9_MKvhp73KkY7IqJoWib2_edRuLMaXULkDpWwQeXfRTRxevDfQUo2AZ9pCBTP64o2yZQamXZ-QI6W2nwyBLJouoclpPkKQsah4isYj_zWTjlk7A3d_U0qH0l9Kay1bByspR1Q',
    label: 'IDLE // ?',
    badgeClass: 'border-[3px] border-[#161412] bg-[#FFC700] text-[#161412]',
    alt: '戴着耳机的波普猫咪待机状态',
  },
  poke: {
    src: 'https://lh3.googleusercontent.com/aida/ALJJyrCWuppyphB2YkUDvvbNTc71LM23NxPDz0mNuJyV8CBMktD_GCPf4I7br8kM1Krqrnmj-0woV2dTgpHghcOkqgQJiUj_Yx-LRx78hW5AKqsbaMLQDA8SiRVCV976BSf2Gdu5xKQNyrEh8l7rGsz5qkXxZ0o2EP70U8Zm8c0292MfSPmkmRaqH75NpPowvT6OzW6NO_mma8iqdmKDB0s6z8MliJVjO9DgPFTD9sFR_FnfYhUZf7yv5-PkJFc',
    label: 'POKE // !?',
    badgeClass: 'border-[3px] border-[#161412] bg-[#F7EFEA] text-[#161412]',
    alt: '被戳到晕眩举爪的波普猫咪差分',
  },
  fever: {
    src: 'https://lh3.googleusercontent.com/aida/ALJJyrA-rFvc21c-ddCTLDA58iP3_ZsDqfQi3Zf_qRrXu0XOPaIcaTFwpoA45n8G6eMbz9L_kqtbBBqlnmm4UQ1z55GKczFgfNnmFNlRWXtjdyWgydl61TBE0RXnt6LFihTIz_vgHditM4KDsgjmMytDvUbvUNuAFRnYpUHu_vpQ3c5KIL8IKzU6lbKDQBcEhTCv4flJ6sVACeIDS69KLLAw3NH4oknuQGvki4qA0CWWJSMyG-GwYuHuPfyCKYo',
    label: 'FEVER!!',
    badgeClass: 'border-[3px] border-[#161412] bg-[#FF4D2D] text-[#FFFDFB]',
    alt: '戴上像素墨镜进入狂热模式的波普猫咪差分',
  },
};

export const SILK_REEL_IMAGE =
  'https://lh3.googleusercontent.com/aida/ALJJyrDcYRvxUrPNH6sOZTXYbdndtwkd6qfNUc7vkJbHAwkQhDw_1qrV9M7RDqqKGwhvIkueqyP_cdNfwtpS_PbsfWAlRlc3maTKir1wZemTGfeUI7msevohxeq1ghjefwIgWcZqOmQlisZiG_4Z-2mZ7zLkfRi07w9eGG7yeg9GJvRRg7gYL72vLZWAfMM9ctfHJ7PXIK1oh9VpbMBiFUaZEiKxBbFgTWR9cigaQSIVJWYVmFlCzrK304zBqA';

export const SELECTED_WORKS: WorkItem[] = [
  {
    index: '01',
    kicker: '01 · KINETIC WAVE',
    title: 'SONIC SCULPTURE',
    motion: 'a',
    cursorLabel: 'VIEW 01',
    headerBgClass: 'bg-[#FFE8A3]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    kind: 'cover',
    bgHex: '#FBE5D8',
    imageSrc:
      'https://lh3.googleusercontent.com/aida/ALJJyrCTX_eGz0Yo04qN7M36P6DTZvq1lVehxjoYSaW7depPWmvDlJPkb0BJ5wNBiITOAtmlvs7mrJarFRyIdnYFdg2quib0NsI3ZkkQ4Z27O_0j2nptijcxD1NoZ75KlerjbEoCfgDBI4xsbuYD7Bjx22RYmeNSPbXIi0f3kBSs8vPHYoYy0nn4GHTPAndCN0BTemb8WApBPAS6vQ9-i6Na-7NdL7AFBEysyB8pbHrGhLS5a6-fsnjRnpYMbEuRfKUi',
    imageAlt: '01 声波雕塑作品',
    year: '2026',
    role: 'WebGL Shader & Audio Visualization',
    stack: ['Three.js', 'GLSL', 'Web Audio API', 'GSAP'],
    summary:
      '实时声波雕塑装置的数字孪生实验。将低频脉冲映射到顶点法线位移与色散边界，在快速滚动中呈现软性磁带的曲面张力。',
  },
  {
    index: '02',
    kicker: '02 · MASCOT LAB',
    title: 'POKE REACTION',
    motion: 'b',
    cursorLabel: 'VIEW 02',
    headerBgClass: 'bg-[#FFB7B2]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#FFF8F3] border border-[#4A342E]/25',
    staggered: true,
    sticker: 'POKE!',
    kind: 'cover',
    bgHex: '#F9D8D3',
    imageSrc:
      'https://lh3.googleusercontent.com/aida/ALJJyrBRO-jyng0g6yeiBISy1cUfW2sJKvtFGW5EUNhDOHeOiaaYNyVs3ui7yBRFFYJeBzzB0Liqzc6EZ-jLkpRQVvFX6MeaC9W6nYAro4xPv-_Bo2Dw_XDloP_53jvBNJ8rNt-q9FbZ5KGVXeBzLZxGfBwQSnEaNFfKuXhSCNdZuXs2y0OCrXtIF8bKNKsSH32OE_UztaDkxIbwNWz5O9YaVvzqLzj5EwZO9HJM_ZaxwbzSXPnC6O7eBKmmBn5CNQ',
    imageAlt: '02 波普猫咪差分角色',
    year: '2026',
    role: 'Character State Machine & Tactile UI',
    stack: ['React', 'GSAP Timeline', 'Squash & Stretch', 'Pop Art'],
    summary:
      '围绕三态差分波普角色构建的高反馈微交互实验室。结合挤压拉伸曲线、连续点击连击判定与物理惯性震落机制。',
  },
  {
    index: '03',
    kicker: '03 · HYPER AUDIO',
    title: 'RETRO FREQUENCY',
    motion: 'a',
    cursorLabel: 'VIEW 03',
    headerBgClass: 'bg-[#FFD5B8]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    kind: 'cover',
    bgHex: '#FCE7D6',
    imageSrc:
      'https://lh3.googleusercontent.com/aida/ALJJyrBYIxyTe663KUcaDmBlKmIAwx0cf5Pha41eTwkbdoQ52q9C3djUos5FZwkixDMJ4vizzP-hCL5uWUqQ41dlnYENwaHOE8jWDcW9BOE92GJg3PtlX7lxujyxntuP2hcxW0cKxpib4jvz29bvvxfnbODiy9hCajmTR3TCWd27JxYqnu0rdFdkqEc60OBo6AfxlFDWRqCIJW-Klk0fTOqY9A-sBGNStG4SQ89o_REnsLerB4mm7oi3w3oGX9RZyVwQ',
    imageAlt: '03 复古未来音频视觉',
    year: '2025',
    role: 'Creative Direction & Motion System',
    stack: ['GLSL Chromatic Aberration', 'ScrollTrigger', 'Lenis'],
    summary:
      '复古未来主义电台频率视觉系统。通过暖杏桃与奶油焦糖配色，重构模拟磁带与示波器扫描线的柔和数字体验。',
  },
  {
    index: '04',
    kicker: '04 · SIGNAL PRISM',
    title: 'PRISM COLLAGE',
    motion: 'b',
    cursorLabel: 'VIEW 04',
    headerBgClass: 'bg-[#FAD2E1]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#FFE8A3] border border-[#4A342E]/25',
    staggered: true,
    sticker: 'LIVE',
    kind: 'cover',
    bgHex: '#F9E1EA',
    imageSrc:
      'https://lh3.googleusercontent.com/aida/ALJJyrACRhVHSduIf0ClH5r185ZGbzjZIuIRmpFai4WswPvUzK4jA0NLNcvo6dt0fXv5zTMB9iDS5XSS04VPA4bWdSlhamIYP-TkhFLLcab-4jhrjQg_U-uEg6M06nDzoboZJUwD7PstW3jlVqhJbniRSY2vWJQH7KHy-X3ToaFC7Rl86mbPpnFEUAHLKwko4VWU4oFG4jKdZE3U7uc83V1JqloYtkC3LtcEjMrVn8Q4XwrGTMVdhrGlXiXBvu0',
    imageAlt: '04 信号棱镜实验视觉',
    year: '2026',
    role: 'Optical Shader & Editorial Grid',
    stack: ['Three.js', 'SDF Masking', 'RGB Dispersion'],
    summary:
      '多通道棱镜拼贴实验。片元着色器依据滚动速率动态调节 RGB 三通道采样偏移，在高速滑动时产生清晰的光学色散。',
  },
  {
    index: '05',
    kicker: '05 · MOTION STUDY',
    title: 'FLUID DAMPING',
    motion: 'a',
    cursorLabel: 'VIEW 05',
    headerBgClass: 'bg-[#F6BD98]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#FFF8F3] border border-[#4A342E]/25',
    kind: 'poster',
    bgHex: '#FFB7B2',
    posterNum: '05',
    posterTextClass: 'text-[#4A342E]',
    year: '2026',
    role: 'Physics Interpolation & Scroll Curve',
    stack: ['Lenis Inertia', 'Lerp 0.11', '3D Perspective'],
    summary:
      '基于 0.11 阻尼插值系数的丝滑惯性研究。当滚轮速度归零时，画布内凹 Z 轴与 0.94 动态缩放平稳回弹至零失真平面。',
  },
  {
    index: '06',
    kicker: '06 · TYPE SYSTEM',
    title: 'KINETIC GRID',
    motion: 'b',
    cursorLabel: 'VIEW 06',
    headerBgClass: 'bg-[#FFE8A3]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    staggered: true,
    kind: 'poster',
    bgHex: '#FFE8A3',
    posterNum: '06',
    posterTextClass: 'text-[#4A342E]',
    year: '2026',
    role: 'Soft Macaron Typography Architecture',
    stack: ['Syne Display', 'Azeret Mono', 'Split-Char Engine'],
    summary:
      '圆润温柔的马卡龙色块与克制印刷网格的碰撞。字符级弹性拆解、滚动速率斜切与软萌糖霜阴影共同建立轻盈的视觉节奏。',
  },
];
