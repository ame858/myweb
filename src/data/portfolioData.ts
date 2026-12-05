import { VitrineToyKind } from '../utils/vitrineLab';

export const CLOUD_PATISSERIE_FILM_SRC =
  '/assets/aistudio/Camera_gliding_through_travertin__8058fe06_1080p__1__267f0593.mp4';
export const MILLE_FEUILLE_FILM_SRC =
  '/assets/aistudio/Mille-feuille_pastry_layers_floa__8e2bb93d_f66778aa.mp4?v=sr1080';
export const CREME_BRULEE_FILM_SRC =
  '/assets/aistudio/Torch-caramelizing_vanilla_cr_me__049150d9_09eceb23.mp4?v=sr1080';
export const GOLD_LEAF_FILM_SRC =
  '/assets/aistudio/Gold_leaf_landing_on_cake_0fdf71dc_8420010a.mp4?v=sr1080';
export const ATTITUDE_REEL_FILM_SRC =
  '/assets/aistudio/Motion_design_portfolio_intro_reel_0a31455e_1080p_ef33f22c.mp4';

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
    subtitleCn: '洞石拱门与粉色云海间的失重马卡龙 3D 影像',
    motion: 'a',
    cursorLabel: 'WATCH',
    headerBgClass: 'bg-[#FFB7B2]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#FFE8A3]',
    status: 'live',
    statusLabel: '1080P FILM',
    kind: 'cinema-film',
    videoSrc: CLOUD_PATISSERIE_FILM_SRC,
    bgHex: '#E6D4C7',
    imageAlt: '穿过暖奶油色法式洞石拱门与云海的失重草莓马卡龙 3D 短片',
    year: '2026',
    role: '3D Visual Direction · Motion Film',
    stack: ['1080p Cinema Loop', 'Zero-G Art Direction', 'Atmospheric Lighting'],
    summary:
      '面向法式甜点超现实美学的 3D 影像探索：镜头在柔和晨光中缓缓穿过悬浮于蜜桃云海上的洞石拱门，定格一颗失重悬停的哑光草莓马卡龙。',
  },
  {
    index: '02',
    kicker: '02 · MACRO MOTION',
    discipline: 'Macro 3D / Pastry Physics',
    title: 'MILLE-FEUILLE',
    subtitleCn: '失重千层酥皮与香草籽卡仕达的微距合拢瞬间',
    motion: 'b',
    cursorLabel: 'WATCH',
    headerBgClass: 'bg-[#FFD5B8]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    status: 'live',
    statusLabel: '1080P FILM',
    kind: 'cinema-film',
    videoSrc: MILLE_FEUILLE_FILM_SRC,
    bgHex: '#18100C',
    imageAlt: '暗调光影下失重悬浮并轻脆合拢的法式千层酥皮与香草奶油微距短片',
    year: '2026',
    role: 'Macro 3D Simulation · Sound Design',
    stack: ['Micro-Crumb Particle', 'Vanilla Cream Soft-Body', 'Dark Studio Lighting'],
    summary:
      '暗室微距镜头定格三层焦香酥皮在半空缓缓贴合、挤出马达加斯加香草籽奶油的瞬间，金黄碎屑在逆光中如星尘四散。',
  },
  {
    index: '03',
    kicker: '03 · THERMAL CRAFT',
    discipline: 'Flame & Glass / Tactile Film',
    title: 'CRÈME BRÛLÉE',
    subtitleCn: '炽焰炙烤焦糖与琥珀糖壳微距碎裂影像',
    motion: 'a',
    cursorLabel: 'WATCH',
    headerBgClass: 'bg-[#FFE8A3]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    status: 'live',
    statusLabel: '1080P FILM',
    kind: 'cinema-film',
    videoSrc: CREME_BRULEE_FILM_SRC,
    bgHex: '#1A110C',
    imageAlt: '喷枪火焰炙烤香草布蕾表面焦糖沸腾并清脆碎裂成琥珀玻璃的微距短片',
    year: '2026',
    role: 'Material Shader · Thermal Motion',
    stack: ['Caramel Glass Fracture', 'Flame Caustics', 'ASMR Foley'],
    summary:
      '从蓝色喷枪火舌掠过砂糖表面沸腾起泡，到琥珀色焦糖硬壳清脆裂开露出香草布蕾的微距感官切片，极致还原法式甜点的温度与脆感。',
  },
  {
    index: '04',
    kicker: '04 · LUXURY TEXTURE',
    discipline: 'Mirror Glaze / Foil Drift',
    title: 'GOLD LEAF',
    subtitleCn: '24K 金箔失重飘落覆盆子镜面慕斯蛋糕',
    motion: 'b',
    cursorLabel: 'WATCH',
    headerBgClass: 'bg-[#F5E4D9]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#E46B78]',
    status: 'live',
    statusLabel: '1080P FILM',
    kind: 'cinema-film',
    videoSrc: GOLD_LEAF_FILM_SRC,
    bgHex: '#150B0A',
    imageAlt: '黑暗舞台中一片 24K 金箔缓缓飘落贴合在覆盆子镜面慕斯上的微距短片',
    year: '2026',
    role: 'Cloth Foil Drift · Specular Glaze',
    stack: ['24K Foil Cloth Sim', 'Mirror Glaze Dew', 'Chiaroscuro Rim Light'],
    summary:
      '深邃暗场里，一片轻如蝉翼的 24K 金箔随空气微流缓缓翻转飘落，轻柔贴合在凝结露珠的红丝绒覆盆子镜面慕斯之上。',
  },
  {
    index: '05',
    kicker: '05 · SIGNATURE REEL',
    discipline: 'Motion Design / Brand Film',
    title: 'ATTITUDE REEL',
    subtitleCn: 'MYUNAME 个人动态设计片头与丝带视觉宣言',
    motion: 'a',
    cursorLabel: 'WATCH',
    headerBgClass: 'bg-[#FFB7B2]',
    headerTextClass: 'text-[#4A342E]',
    dotClass: 'bg-[#FFE8A3]',
    status: 'live',
    statusLabel: '1080P REEL',
    kind: 'cinema-film',
    videoSrc: ATTITUDE_REEL_FILM_SRC,
    bgHex: '#2A1814',
    imageAlt: 'MYUNAME 个人动态设计作品集片头：草莓马卡龙、丝绸缎带与 SWEET ATTITUDE 立体字',
    year: '2026',
    role: 'Creative Direction · Octane Motion',
    stack: ['Octane Render', 'Satin Ribbon Flow', 'Sculpted 3D Type'],
    summary:
      '浓缩个人视觉语言的动态宣言短片：悬浮草莓马卡龙、丝绒奶油缎带交织 UI 线框，最终落定于暖陶红舞台中央的雕塑感 SWEET ATTITUDE 立体字。',
  },
];
