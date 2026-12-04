import { VitrineToyKind } from '../utils/vitrineLab';

export const CLOUD_PATISSERIE_FILM_SRC =
  '/assets/aistudio/Camera_gliding_through_travertin__8058fe06_1080p__1__267f0593.mp4';

export interface WorkItem {
  index: string;
  kicker: string;
  discipline: string;
  title: string;
  subtitleCn: string;
  motion: 'a' | 'b';
  cursorLabel: string;
  headerBgClass: string;
  headerTextClass: string;
  dotClass: string;
  staggered?: boolean;
  status: 'live' | 'oven';
  statusLabel: string;
  kind: 'vitrine-toy' | 'oven-teaser' | 'kinetic-reel' | 'cinema-film';
  toyKind?: VitrineToyKind;
  videoSrc?: string;
  playHint?: string;
  bakeProgress?: number;
  baseTempC?: number;
  baseNudges?: number;
  bgHex: string;
  imageAlt?: string;
  year: string;
  role: string;
  stack: string[];
  summary: string;
  recipeNote?: string;
}

export const SELECTED_WORKS: WorkItem[] = [
  {
    index: '01',
    kicker: '01 · 3D VISUAL STUDY',
    discipline: '3D Direction / Flow Film',
    title: 'CLOUD PATISSERIE',
    subtitleCn: '洞石拱门与粉色云海间的失重马卡龙 3D 影像研究',
    motion: 'a',
    cursorLabel: 'WATCH',
    headerBgClass: 'bg-[#FFB7B2]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#FFE8A3]',
    status: 'live',
    statusLabel: '1080P FILM LOOP',
    kind: 'cinema-film',
    videoSrc: CLOUD_PATISSERIE_FILM_SRC,
    bgHex: '#E6D4C7',
    imageAlt: '穿过暖奶油色法式洞石拱门与云海的失重草莓马卡龙 3D 短片',
    year: '2026',
    role: '3D Visual Direction · Motion Film',
    stack: ['1080p Cinema Loop', 'Zero-G Art Direction', 'Atmospheric Lighting'],
    summary:
      '一次面向法式甜点超现实美学的 3D 影像探索：镜头在柔和晨光中缓缓穿过悬浮于蜜桃云海上的洞石拱门，定格一颗失重悬停的哑光草莓马卡龙。点击可展开完整有声影院视角。',
  },
  {
    index: '02',
    kicker: '02 · CLOTH & WAVE',
    discipline: 'GLSL Silk / Interactive Canvas',
    title: 'SILK MOTION',
    subtitleCn: '从第二屏延伸出的暗调丝绸波纹与交互风场切片',
    motion: 'b',
    cursorLabel: 'GLIDE',
    headerBgClass: 'bg-[#FFD5B8]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    status: 'live',
    statusLabel: 'INTERACTIVE STUDY',
    kind: 'vitrine-toy',
    toyKind: 'silk-loom',
    playHint: '移动光标拨动丝绸织面，点击激起一阵暖风涟漪',
    bgHex: '#2A1814',
    year: '2026',
    role: 'Interactive Satin Ribbon Field',
    stack: ['Harmonic Waves', 'Pointer Ripple', 'Satin Specular'],
    summary:
      '把第二屏丝绸抽离的织物手感拆成独立可把玩的视觉切片：深可可暗调舞台上，草莓粉、蜜桃杏与开心果绿缎带随光标轨迹轻柔起伏、避让并泛出丝绸珠光。',
  },
  {
    index: '03',
    kicker: '03 · SOFT PHYSICS',
    discipline: 'Coupled Springs / Tactile Study',
    title: 'SWEET PHYSICS',
    subtitleCn: '28 节点耦合弹簧阻尼模拟的草莓软糖触觉实验',
    motion: 'a',
    cursorLabel: 'POKE',
    headerBgClass: 'bg-[#FFE8A3]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    status: 'live',
    statusLabel: 'INTERACTIVE STUDY',
    kind: 'vitrine-toy',
    toyKind: 'jelly',
    playHint: '轻触或划过果冻表面，感受耦合弹簧阻尼回弹',
    bgHex: '#FFF1E8',
    year: '2026',
    role: '28-Node Soft-Body Spring Study',
    stack: ['Canvas2D', 'Coupled Springs', 'Damped Harmonics'],
    summary:
      '用 28 个环形耦合弹簧阻尼节点模拟法式草莓慕斯果冻的表面张力。不用厚重物理引擎，也能做出轻戳即凹陷、涟漪绕圈回弹的Q弹手感。',
  },
  {
    index: '04',
    kicker: '04 · OPEN SLOT',
    discipline: 'In The Oven · Next Study',
    title: 'NEXT EXPERIMENT',
    subtitleCn: '留给下一件让我熬夜打磨的 3D 短片或交互实验',
    motion: 'b',
    cursorLabel: 'PEEK',
    headerBgClass: 'bg-[#F5E4D9]',
    headerTextClass: 'text-[#876960]',
    dotClass: 'bg-[#E46B78]/65',
    status: 'oven',
    statusLabel: 'IN THE OVEN · 68%',
    kind: 'oven-teaser',
    bakeProgress: 68,
    baseTempC: 175,
    baseNudges: 14,
    bgHex: '#FAF1EA',
    year: 'SOON',
    role: 'Reserved Index Slot · Open Collab',
    stack: ['GLSL Glaze', '3D Motion', 'Open For Ideas'],
    summary:
      '把索引的最后一行故意留给正在酝酿的新作品——不凑数、不放模板案例。你可以点击「帮我升温」催更下一道实验，或者直接给我发张小纸条聊聊你想做的创意网页。',
    recipeNote: '目前正在打磨糖霜次表面光泽与下一段 3D 短片；如果有想一起折腾的想法，欢迎随时联系我。',
  },
];
