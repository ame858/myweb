import * as THREE from 'three';

export const MACARON_SHELL_RADIUS = 1.56;
export const MACARON_SHELL_HEIGHT = 0.74;
export const MACARON_PRIMARY_RING_RADIUS = 2.02;
export const MACARON_SECONDARY_RING_RADIUS = 2.14;
export const MACARON_MAX_RING_TILT_SIN = 0.89; // Max |sin(rx)| across Saturn-angled rings
export const MACARON_MAX_RING_TILT_COS = 0.62; // Max |cos(rx)| for vertical clearance below header nav

export interface MacaronStageLayout {
  scale: number;
  z: number;
  yLift: number;
  projectedBodyDiameter: number;
  projectedOuterRingHalfWidth: number;
  projectedOuterRingTopPx: number;
  maxFrontZ: number;
}

export interface PatisserieMacaronUpdateParams {
  time: number;
  dt: number;
  spinAngle: number;
  bounceOffset: number;
  expandMix: number;
  smoothMouseX: number;
  smoothMouseY: number;
  isHovered: boolean;
}

export interface PatisserieMacaronRig {
  root: THREE.Group;
  stack: THREE.Group;
  topAssembly: THREE.Group;
  bottomAssembly: THREE.Group;
  jamCore: THREE.Mesh;
  primaryRing: THREE.Mesh;
  secondaryRing: THREE.Mesh;
  satelliteGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  raycastTargets: THREE.Object3D[];
  update: (params: PatisserieMacaronUpdateParams) => void;
  dispose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Pure deterministic layout solver for the Hero 3D Macaron sculpture.
 * Enlarges the sculpture substantially (~540px body on 1440x900) while guaranteeing:
 * 1. Outer decorative rings stay strictly within the horizontal viewport (including 390px mobile).
 * 2. Frontmost Z of the entire sculpture + rings stays strictly behind the MYUNAME orbital arc.
 */
export function computeMacaronStageLayout(
  vw: number,
  vh: number,
  cameraDist: number
): MacaronStageLayout {
  const safeVw = Math.max(240, vw);
  const safeVh = Math.max(240, vh);
  const safeDist = Math.max(300, cameraDist);

  // Place Macaron deep enough behind z=0 that enlarged + Saturn-tilted rings stay strictly behind MYUNAME
  const z = -clamp(safeDist * 0.31, 305, 405);
  const projFactor = safeDist / (safeDist - z);

  // Target generous body presence (~525px on 1440x900, ~385px on 1024x640, ~245px on 390x844)
  const desiredScale = Math.min(safeVw * (safeVw < 640 ? 0.34 : 0.27), safeVh * 0.255, 220);

  // Exact horizontal containment for the outermost accent ring & satellites
  const maxHalfRingCss = safeVw * (safeVw < 640 ? 0.44 : 0.42);
  const maxScaleByWidth = maxHalfRingCss / (MACARON_SECONDARY_RING_RADIUS * projFactor);

  // Guarantee frontmost Z stays safely behind z = +20 (outer MYUNAME back faces sit >= +45)
  const frontExtentFactor = MACARON_SECONDARY_RING_RADIUS * MACARON_MAX_RING_TILT_SIN;
  const maxScaleByDepth = (-z + 20) / frontExtentFactor;

  const scale = clamp(Math.min(desiredScale, maxScaleByWidth, maxScaleByDepth), 64, 220);
  // Subtle upward lift so dome shines above MYUNAME while rings stay well below the top navigation bar
  const yLift = Math.min(28, safeVh * 0.032);

  const projectedBodyDiameter = 2 * MACARON_SHELL_RADIUS * scale * projFactor;
  const projectedOuterRingHalfWidth = MACARON_SECONDARY_RING_RADIUS * scale * projFactor;
  const projectedOuterRingHalfHeight =
    MACARON_SECONDARY_RING_RADIUS * MACARON_MAX_RING_TILT_COS * scale * projFactor;
  const projectedOuterRingTopPx = safeVh * 0.5 - yLift - projectedOuterRingHalfHeight;
  const maxFrontZ = z + frontExtentFactor * scale;

  return {
    scale,
    z,
    yLift,
    projectedBodyDiameter,
    projectedOuterRingHalfWidth,
    projectedOuterRingTopPx,
    maxFrontZ,
  };
}

/**
 * Analytical dome height `y(r)` for the top/bottom macaron shell so all toppings
 * (glaze drizzle, pistachio crumbs, sugar pearls, gold-leaf flakes) sit flush on the curve.
 */
export function macaronDomeSurfaceY(
  r: number,
  radius: number = MACARON_SHELL_RADIUS,
  height: number = MACARON_SHELL_HEIGHT
): number {
  const domeRadius = radius * 0.962;
  const domeBaseY = height * 0.24;
  const domeSpanY = height - domeBaseY;
  const u = clamp(r / domeRadius, 0, 1);
  // Full Parisian shoulder curve with zero slope at crown (u = 0)
  return domeBaseY + domeSpanY * Math.pow(Math.max(0, 1 - u * u), 0.46);
}

/**
 * Analytical outward unit normal on the macaron dome at (x, z).
 */
function macaronDomeNormal(
  x: number,
  z: number,
  radius: number = MACARON_SHELL_RADIUS,
  height: number = MACARON_SHELL_HEIGHT
): THREE.Vector3 {
  const r = Math.hypot(x, z);
  if (r < 1e-4) return new THREE.Vector3(0, 1, 0);
  const eps = 0.012;
  const y1 = macaronDomeSurfaceY(Math.max(0, r - eps), radius, height);
  const y2 = macaronDomeSurfaceY(Math.min(radius * 0.95, r + eps), radius, height);
  const dydr = (y2 - y1) / (2 * eps);
  // Tangent along radial direction is (x/r, dydr, z/r); outward normal is (-dydr * x/r, 1, -dydr * z/r)
  return new THREE.Vector3((-dydr * x) / r, 1, (-dydr * z) / r).normalize();
}

/**
 * Deterministic PRNG (Mulberry32) so procedural textures and crumb placements
 * are 100% consistent across page loads with zero visual jitter.
 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth domed Parisian macaron shell (LatheGeometry) using `macaronDomeSurfaceY`.
 */
export function createDomedMacaronShell(
  radius: number = MACARON_SHELL_RADIUS,
  height: number = MACARON_SHELL_HEIGHT
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const domeRadius = radius * 0.962;
  const domeBaseY = height * 0.24;

  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(radius * 0.89, 0));
  pts.push(new THREE.Vector2(radius * 0.945, height * 0.08));
  pts.push(new THREE.Vector2(domeRadius, domeBaseY));

  const domeSteps = 22;
  for (let i = 1; i <= domeSteps; i++) {
    const t = i / domeSteps;
    // Concentrate rings near the curved shoulder where curvature is highest
    const u = Math.cos(t * Math.PI * 0.5);
    const r = u * domeRadius;
    const y = macaronDomeSurfaceY(r, radius, height);
    pts.push(new THREE.Vector2(i === domeSteps ? 0 : Math.max(0, r), y));
  }

  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Iconic ruffled meringue "pied" (foot collar) encircling the base of each shell.
 * Multi-harmonic organic scalloped edge with porous bubbly relief.
 */
export function createRuffledPiedGeometry(
  radius: number = MACARON_SHELL_RADIUS,
  footHeight: number = 0.22
): THREE.BufferGeometry {
  const radialSegs = 96;
  const heightSegs = 10;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = bottom seam, 1 = upper tuck under dome
    const yBase = v * footHeight;
    // Bulge outward in middle of skirt, tuck gently at top & bottom
    const bulge = Math.sin(v * Math.PI);
    const baseR = radius * (0.945 + 0.068 * bulge - 0.015 * v);

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;

      // Multi-harmonic organic ruffled meringue skirt
      const ruffle =
        (Math.sin(theta * 17) * 0.026 +
          Math.cos(theta * 29 + 1.1) * 0.017 +
          Math.sin(theta * 43 + 2.4) * 0.01 +
          Math.cos(theta * 11 - 0.6) * 0.012) *
        (0.35 + 0.65 * bulge);

      const microPore = Math.sin(theta * 31 + v * 11.5) * 0.008 * bulge;
      const r = baseR + ruffle + microPore;

      // Slight wavy crown line where pied meets shell
      const yWave =
        (Math.sin(theta * 19 + 0.5) * 0.01 + Math.cos(theta * 33) * 0.006) *
        Math.sin(v * Math.PI * 0.85);

      positions.push(Math.cos(theta) * r, yBase + yWave, Math.sin(theta) * r);
      uvs.push(u * 4, v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Star-tip piped buttercream swirl filling with 18 radial scalloped flutes
 * and a gentle helical patisserie twist.
 */
export function createPipedCreamGeometry(
  radius: number = 1.49,
  thickness: number = 0.48
): THREE.BufferGeometry {
  const radialSegs = 108;
  const heightSegs = 14;
  const flutes = 18;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = bottom, 1 = top
    const s = v * 2 - 1; // -1 .. +1
    const y = s * (thickness * 0.5);
    // Plump pillow profile, tucking smoothly into both shells
    const pillow = Math.pow(Math.max(0, 1 - s * s * 0.82), 0.55);
    const baseR = radius * (0.86 + 0.14 * pillow);

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      // Soft helical star-tip piping flutes
      const twist = s * 0.24;
      const fluteWave = Math.cos(flutes * (theta + twist));
      const r = baseR + fluteWave * 0.068 * pillow;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u * 3, v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Glossy ruby-raspberry jam core nested inside the buttercream ring,
 * with delicate organic jam lobes peeking out along the center seam and gleaming when expanded.
 */
export function createJamCoreGeometry(
  radius: number = 1.46,
  thickness: number = 0.3
): THREE.BufferGeometry {
  const radialSegs = 72;
  const heightSegs = 10;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs;
    const s = v * 2 - 1;
    const y = s * (thickness * 0.5);
    const bulge = Math.sqrt(Math.max(0, 1 - s * s * 0.85));

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      // Organic glossy coulis wave that subtly peeks between buttercream scallops
      const coulisLobe =
        (Math.sin(theta * 7 + 0.4) * 0.055 + Math.cos(theta * 13 - 0.8) * 0.03) * bulge;
      const r = radius * (0.86 + 0.16 * bulge) + coulisLobe;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u * 2, v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sinuous glossy vanilla glaze drizzle hugging the analytical top dome surface.
 */
export function createDomeDrizzleGeometry(
  radius: number = MACARON_SHELL_RADIUS,
  height: number = MACARON_SHELL_HEIGHT
): THREE.TubeGeometry {
  const tubeRadius = 0.034;
  const controlPts: THREE.Vector3[] = [];
  const sweeps = 68;
  const maxSpan = radius * 0.78;
  // Diagonal patisserie drizzle rotated ~24 deg so it catches studio keylight nicely
  const cosA = Math.cos(0.42);
  const sinA = Math.sin(0.42);

  for (let i = 0; i <= sweeps; i++) {
    const t = i / sweeps; // 0 .. 1
    const s = t * 2 - 1; // -1 .. +1 across shell
    const envelope = Math.sqrt(Math.max(0.08, 1 - s * s * 0.82));
    const localU = s * maxSpan * 0.92;
    const localV = Math.sin(t * Math.PI * 5.0) * maxSpan * 0.64 * envelope;

    const x = localU * cosA - localV * sinA;
    const z = localU * sinA + localV * cosA;
    const r = Math.hypot(x, z);
    // Embed slightly (0.58 * tubeRadius) into shell so drizzle fuses naturally onto the dome
    const y = macaronDomeSurfaceY(r, radius, height) + tubeRadius * 0.56;
    controlPts.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.5);
  return new THREE.TubeGeometry(curve, 128, tubeRadius, 10, false);
}

/**
 * Procedural almond-flour micro-grain bump texture (linear / NoColorSpace).
 */
function createAlmondGrainBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    const rand = createSeededRandom(202604);
    for (let i = 0; i < 4200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 1.9;
      const v = Math.floor(104 + rand() * 48);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

/**
 * Procedural porous meringue bump texture for the ruffled "pied" collar (linear / NoColorSpace).
 */
function createMeringuePoreBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#868686';
    ctx.fillRect(0, 0, size, size);
    const rand = createSeededRandom(202609);
    // Airy baked meringue bubbles & crisp ridges
    for (let i = 0; i < 1400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.2 + rand() * 3.8;
      const isPore = rand() < 0.56;
      const shade = isPore ? Math.floor(38 + rand() * 42) : Math.floor(165 + rand() * 68);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.72)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

/**
 * Soft warm patisserie contact shadow under the hovering macaron.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(154, 82, 68, 0.28)');
    grad.addColorStop(0.5, 'rgba(182, 112, 92, 0.10)');
    grad.addColorStop(1, 'rgba(255, 248, 243, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a small organic crinkled gold-leaf foil patch geometry.
 */
function createGoldLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.11, -0.05);
  shape.lineTo(-0.04, -0.09);
  shape.lineTo(0.08, -0.06);
  shape.lineTo(0.12, 0.03);
  shape.lineTo(0.03, 0.09);
  shape.lineTo(-0.07, 0.07);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Subtle hand-applied foil crinkle in Z
    const crinkle = Math.sin(x * 26) * 0.008 + Math.cos(y * 31) * 0.007;
    pos.setZ(i, crinkle);
  }
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the multi-layered Parisian Patisserie 3D Macaron rig:
 * - Rich strawberry-rose top & apricot-caramel bottom almond-grain shells
 * - Ruffled porous meringue "pied" skirts on both shells
 * - 18-flute star-tip piped buttercream swirl + glossy ruby-raspberry jam core
 * - Glossy vanilla glaze drizzle, 26 faceted pistachio crumbs, 14 champagne sugar pearls, 3 24k gold-leaf flakes
 * - Double slender jewelry orbit rings + patisserie satellites
 */
export function createPatisserieMacaron(maxAnisotropy: number = 4): PatisserieMacaronRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const almondBump = createAlmondGrainBumpTexture(maxAnisotropy);
  const meringueBump = createMeringuePoreBumpTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  textures.push(almondBump, meringueBump, shadowTex);

  const root = new THREE.Group();
  const stack = new THREE.Group();
  root.add(stack);

  // Geometries
  const shellGeo = createDomedMacaronShell(MACARON_SHELL_RADIUS, MACARON_SHELL_HEIGHT);
  const piedGeo = createRuffledPiedGeometry(MACARON_SHELL_RADIUS, 0.22);
  const pipedCreamGeo = createPipedCreamGeometry(1.49, 0.48);
  const jamCoreGeo = createJamCoreGeometry(1.46, 0.3);
  const drizzleGeo = createDomeDrizzleGeometry(MACARON_SHELL_RADIUS, MACARON_SHELL_HEIGHT);
  const pistachioGeo = new THREE.DodecahedronGeometry(0.072, 0);
  const pearlGeo = new THREE.SphereGeometry(0.046, 14, 14);
  const goldLeafGeo = createGoldLeafGeometry();
  const primaryRingGeo = new THREE.TorusGeometry(MACARON_PRIMARY_RING_RADIUS, 0.056, 28, 112);
  const secondaryRingGeo = new THREE.TorusGeometry(MACARON_SECONDARY_RING_RADIUS, 0.024, 20, 112);
  const smallTorusGeo = new THREE.TorusGeometry(0.3, 0.088, 22, 48);
  const orbGeo = new THREE.SphereGeometry(0.22, 28, 28);
  const miniPearlOrbGeo = new THREE.SphereGeometry(0.11, 20, 20);
  const capsuleGeo = new THREE.CapsuleGeometry(0.09, 0.24, 10, 20);
  const shadowGeo = new THREE.PlaneGeometry(5.1, 5.1);

  geometries.push(
    shellGeo,
    piedGeo,
    pipedCreamGeo,
    jamCoreGeo,
    drizzleGeo,
    pistachioGeo,
    pearlGeo,
    goldLeafGeo,
    primaryRingGeo,
    secondaryRingGeo,
    smallTorusGeo,
    orbGeo,
    miniPearlOrbGeo,
    capsuleGeo,
    shadowGeo
  );

  // Materials — calibrated for warm studio ACES lighting so strawberry, caramel, meringue, jam, pistachio & gold pop vividly
  const topShellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DC6274'),
    roughness: 0.34,
    metalness: 0.0,
    bumpMap: almondBump,
    bumpScale: 0.011,
    clearcoat: 0.28,
    clearcoatRoughness: 0.26,
    sheen: 0.56,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color('#FFDCE0'),
    envMapIntensity: 0.92,
  });

  const bottomShellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E38E5F'),
    roughness: 0.36,
    metalness: 0.0,
    bumpMap: almondBump,
    bumpScale: 0.011,
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
    sheen: 0.54,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#FFE8D4'),
    envMapIntensity: 0.9,
  });

  const topPiedMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#EC919C'),
    roughness: 0.78,
    metalness: 0.0,
    bumpMap: meringueBump,
    bumpScale: 0.048,
    clearcoat: 0.03,
    sheen: 0.48,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#FFEAE8'),
    envMapIntensity: 0.7,
  });

  const bottomPiedMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F0B088'),
    roughness: 0.78,
    metalness: 0.0,
    bumpMap: meringueBump,
    bumpScale: 0.048,
    clearcoat: 0.03,
    sheen: 0.46,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#FFF0E2'),
    envMapIntensity: 0.7,
  });

  const pipedCreamMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FAEBD4'),
    roughness: 0.26,
    metalness: 0.0,
    bumpMap: almondBump,
    bumpScale: 0.005,
    clearcoat: 0.44,
    clearcoatRoughness: 0.2,
    sheen: 0.38,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color('#FFFDF8'),
    envMapIntensity: 0.96,
  });

  const jamCoreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#B52145'),
    roughness: 0.08,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.48,
  });

  const drizzleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFDF7'),
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.38,
  });

  const pistachioMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFFFFF'), // Tinted per-instance via setColorAt
    roughness: 0.68,
    metalness: 0.0,
    bumpMap: meringueBump,
    bumpScale: 0.018,
    envMapIntensity: 0.78,
  });

  const sugarPearlMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFE0A0'),
    roughness: 0.12,
    metalness: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    iridescence: 0.58,
    iridescenceIOR: 1.35,
    envMapIntensity: 1.45,
  });

  const goldLeafMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F2B632'),
    roughness: 0.16,
    metalness: 0.94,
    clearcoat: 0.56,
    clearcoatRoughness: 0.1,
    side: THREE.DoubleSide,
    envMapIntensity: 1.65,
  });

  const champagneRingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F7D27A'),
    roughness: 0.14,
    metalness: 0.16,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    iridescence: 0.42,
    iridescenceIOR: 1.33,
    envMapIntensity: 1.32,
  });

  const roseGoldRingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E89D92'),
    roughness: 0.2,
    metalness: 0.7,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.4,
  });

  const roseOrbMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DF6A7C'),
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.94,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.24,
  });

  const pistachioAccentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#74B866'),
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.74,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.1,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });

  materials.push(
    topShellMat,
    bottomShellMat,
    topPiedMat,
    bottomPiedMat,
    pipedCreamMat,
    jamCoreMat,
    drizzleMat,
    pistachioMat,
    sugarPearlMat,
    goldLeafMat,
    champagneRingMat,
    roseGoldRingMat,
    roseOrbMat,
    pistachioAccentMat,
    shadowMat
  );

  // =========================================================================
  // TOP ASSEMBLY (Shell + Ruffled Pied + Glaze Drizzle + Pistachio + Pearls + Gold Leaf)
  // Moving `topAssembly.position.y` cleanly lifts the entire decorated lid on expand!
  // =========================================================================
  const topAssembly = new THREE.Group();
  topAssembly.position.set(0, 0.22, 0);
  stack.add(topAssembly);

  const topShell = new THREE.Mesh(shellGeo, topShellMat);
  topShell.layers.enable(1);
  topShell.userData = { kind: 'macaron' };
  topAssembly.add(topShell);

  const topPied = new THREE.Mesh(piedGeo, topPiedMat);
  topPied.position.set(0, 0.005, 0);
  topPied.layers.enable(1);
  topPied.userData = { kind: 'macaron' };
  topAssembly.add(topPied);

  const drizzleMesh = new THREE.Mesh(drizzleGeo, drizzleMat);
  topAssembly.add(drizzleMesh);

  // Crushed Pistachio Crumbs (InstancedMesh, 26 organic chunks flush on dome)
  const crumbCount = 26;
  const pistachioInstanced = new THREE.InstancedMesh(pistachioGeo, pistachioMat, crumbCount);
  pistachioInstanced.frustumCulled = false;

  const pistachioPalette = [
    new THREE.Color('#6DB862'),
    new THREE.Color('#84C973'),
    new THREE.Color('#569D4D'),
    new THREE.Color('#7BB75E'),
    new THREE.Color('#4B8B43'),
  ];

  const rand = createSeededRandom(94127);
  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const alignQuat = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();

  for (let i = 0; i < crumbCount; i++) {
    // Cluster naturally near the drizzle diagonal band & upper shoulder
    const t = (i + 0.5) / crumbCount;
    const bandAngle = 0.42 + (rand() - 0.5) * 0.95;
    const radialDist = (0.14 + Math.sqrt(rand()) * 0.88) * (MACARON_SHELL_RADIUS * 0.72);
    const sign = i % 2 === 0 ? 1 : -1;
    const theta = bandAngle + sign * (0.2 + t * 2.2) + (rand() - 0.5) * 0.55;
    const x = Math.cos(theta) * radialDist;
    const z = Math.sin(theta) * radialDist;
    const r = Math.hypot(x, z);
    const normal = macaronDomeNormal(x, z);
    const y = macaronDomeSurfaceY(r);

    const sx = 0.65 + rand() * 0.82;
    const sy = 0.42 + rand() * 0.4;
    const sz = 0.58 + rand() * 0.76;

    // Embed slightly along normal so crumbs look pressed into the glaze/shell
    dummy.position.set(
      x + normal.x * 0.022,
      y + normal.y * 0.022,
      z + normal.z * 0.022
    );
    alignQuat.setFromUnitVectors(upVec, normal);
    spinQuat.setFromAxisAngle(upVec, rand() * Math.PI * 2);
    dummy.quaternion.copy(alignQuat).multiply(spinQuat);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();

    pistachioInstanced.setMatrixAt(i, dummy.matrix);
    pistachioInstanced.setColorAt(i, pistachioPalette[i % pistachioPalette.length]);
  }
  pistachioInstanced.instanceMatrix.needsUpdate = true;
  if (pistachioInstanced.instanceColor) {
    pistachioInstanced.instanceColor.needsUpdate = true;
  }
  topAssembly.add(pistachioInstanced);

  // Iridescent Champagne Sugar Pearls (InstancedMesh, 14 spheres flush on dome)
  const pearlCount = 14;
  const pearlInstanced = new THREE.InstancedMesh(pearlGeo, sugarPearlMat, pearlCount);
  pearlInstanced.frustumCulled = false;

  for (let i = 0; i < pearlCount; i++) {
    const theta = i * 2.39996 + 0.55; // Golden angle scatter
    const r = (0.18 + ((i + 0.5) / pearlCount) * 0.64) * MACARON_SHELL_RADIUS;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const normal = macaronDomeNormal(x, z);
    const y = macaronDomeSurfaceY(r);
    const s = 0.78 + (i % 3) * 0.22;

    dummy.position.set(
      x + normal.x * (0.032 * s),
      y + normal.y * (0.032 * s),
      z + normal.z * (0.032 * s)
    );
    dummy.quaternion.identity();
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    pearlInstanced.setMatrixAt(i, dummy.matrix);
  }
  pearlInstanced.instanceMatrix.needsUpdate = true;
  topAssembly.add(pearlInstanced);

  // 3 Hand-applied 24k Gold-Leaf Flakes prominently positioned on the upper-front crown
  const goldPlacements: Array<{ x: number; z: number; yaw: number; scale: number }> = [
    { x: -0.26, z: 0.34, yaw: 0.45, scale: 1.38 },
    { x: 0.42, z: 0.12, yaw: 1.9, scale: 1.22 },
    { x: 0.04, z: 0.64, yaw: -0.75, scale: 1.12 },
  ];
  for (const gp of goldPlacements) {
    const flake = new THREE.Mesh(goldLeafGeo, goldLeafMat);
    const r = Math.hypot(gp.x, gp.z);
    const normal = macaronDomeNormal(gp.x, gp.z);
    const y = macaronDomeSurfaceY(r);
    flake.position.set(
      gp.x + normal.x * 0.018,
      y + normal.y * 0.018,
      gp.z + normal.z * 0.018
    );
    alignQuat.setFromUnitVectors(upVec, normal);
    spinQuat.setFromAxisAngle(upVec, gp.yaw);
    flake.quaternion.copy(alignQuat).multiply(spinQuat);
    flake.scale.setScalar(gp.scale);
    topAssembly.add(flake);
  }

  // =========================================================================
  // CENTER FILLING (Star-Tip Piped Buttercream + Glossy Ruby-Raspberry Jam Core)
  // =========================================================================
  const pipedCream = new THREE.Mesh(pipedCreamGeo, pipedCreamMat);
  pipedCream.layers.enable(1);
  pipedCream.userData = { kind: 'macaron' };
  stack.add(pipedCream);

  const jamCore = new THREE.Mesh(jamCoreGeo, jamCoreMat);
  jamCore.layers.enable(1);
  jamCore.userData = { kind: 'macaron' };
  stack.add(jamCore);

  // =========================================================================
  // BOTTOM ASSEMBLY (Apricot-Caramel Shell + Ruffled Pied)
  // =========================================================================
  const bottomAssembly = new THREE.Group();
  bottomAssembly.position.set(0, -0.22, 0);
  bottomAssembly.rotation.x = Math.PI;
  stack.add(bottomAssembly);

  const bottomShell = new THREE.Mesh(shellGeo, bottomShellMat);
  bottomShell.layers.enable(1);
  bottomShell.userData = { kind: 'macaron' };
  bottomAssembly.add(bottomShell);

  const bottomPied = new THREE.Mesh(piedGeo, bottomPiedMat);
  bottomPied.position.set(0, 0.005, 0);
  bottomPied.layers.enable(1);
  bottomPied.userData = { kind: 'macaron' };
  bottomAssembly.add(bottomPied);

  // Inviting 3/4 overhead patisserie tilt to showcase the dome toppings above MYUNAME
  stack.rotation.set(0.44, -0.26, -0.11);

  // =========================================================================
  // DOUBLE SLENDER SATURN-ANGLED ORBIT RINGS & SATELLITES
  // =========================================================================
  const primaryRing = new THREE.Mesh(primaryRingGeo, champagneRingMat);
  primaryRing.rotation.set(Math.PI * 0.33, 0.2, -0.26);
  primaryRing.layers.enable(1);
  primaryRing.userData = { kind: 'macaron' };
  root.add(primaryRing);

  const secondaryRing = new THREE.Mesh(secondaryRingGeo, roseGoldRingMat);
  secondaryRing.rotation.set(Math.PI * 0.3, -0.32, 0.36);
  root.add(secondaryRing);

  const satelliteGroup = new THREE.Group();
  root.add(satelliteGroup);

  const roseOrb = new THREE.Mesh(orbGeo, roseOrbMat);
  roseOrb.position.set(-1.86, 0.74, 0.42);
  satelliteGroup.add(roseOrb);

  const miniRing = new THREE.Mesh(smallTorusGeo, pipedCreamMat);
  miniRing.position.set(1.84, -0.44, 0.38);
  miniRing.rotation.set(0.65, 0.78, 0.25);
  satelliteGroup.add(miniRing);

  const sprinkleA = new THREE.Mesh(capsuleGeo, pistachioAccentMat);
  sprinkleA.position.set(1.58, 0.94, -0.32);
  sprinkleA.rotation.set(0.5, 0.3, 0.9);
  satelliteGroup.add(sprinkleA);

  const sprinkleB = new THREE.Mesh(capsuleGeo, champagneRingMat);
  sprinkleB.position.set(-1.54, -0.84, 0.32);
  sprinkleB.rotation.set(-0.4, 0.6, -0.7);
  satelliteGroup.add(sprinkleB);

  const goldOrb = new THREE.Mesh(miniPearlOrbGeo, goldLeafMat);
  goldOrb.position.set(1.32, 1.08, 0.28);
  satelliteGroup.add(goldOrb);

  // Soft Grounding Shadow
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI * 0.5;
  contactShadow.position.set(0, -1.92, 0);
  root.add(contactShadow);

  const raycastTargets: THREE.Object3D[] = [
    topShell,
    topPied,
    pipedCream,
    jamCore,
    bottomShell,
    bottomPied,
    primaryRing,
  ];

  const update = ({
    time,
    dt,
    spinAngle,
    bounceOffset,
    expandMix,
    smoothMouseX,
    smoothMouseY,
  }: PatisserieMacaronUpdateParams) => {
    root.rotation.y = smoothMouseX * 0.36;
    root.rotation.x = smoothMouseY * 0.2;

    stack.rotation.x = 0.44 + Math.sin(time * 0.95) * 0.035;
    stack.rotation.y = -0.26 + spinAngle;
    stack.rotation.z = -0.11 + Math.sin(time * 1.1) * 0.035;

    const squash = 1 + bounceOffset * 0.16;
    stack.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

    // Expanding lifts the ENTIRE top assembly (shell + pied + drizzle + crumbs + pearls + gold)
    // and lets the glossy ruby jam core subtly swell into view!
    const gap = expandMix * 0.16;
    topAssembly.position.y = 0.22 + gap;
    bottomAssembly.position.y = -0.22 - gap;
    const jamScale = 1 + expandMix * 0.055;
    jamCore.scale.set(jamScale, 1 + expandMix * 0.28, jamScale);

    // Sleek Saturn-angled double jewelry rings (clamped to MACARON_MAX_RING_TILT_SIN & COS)
    primaryRing.rotation.z = -0.26 + time * 0.24 + spinAngle * 0.22;
    primaryRing.rotation.x = Math.PI * 0.33 + Math.sin(time * 0.8) * 0.035;

    secondaryRing.rotation.z = 0.36 - time * 0.19 - spinAngle * 0.14;
    secondaryRing.rotation.x = Math.PI * 0.3 + Math.cos(time * 0.72) * 0.032;

    // Orbital satellites
    satelliteGroup.rotation.y = -time * 0.2 - smoothMouseX * 0.22;
    roseOrb.position.y = 0.74 + Math.sin(time * 1.85 + 0.5) * 0.12;
    miniRing.position.y = -0.44 + Math.cos(time * 1.55) * 0.11;
    miniRing.rotation.x += dt * 0.62;
    sprinkleA.rotation.z += dt * 0.48;
    sprinkleB.rotation.y -= dt * 0.52;
    goldOrb.position.y = 1.08 + Math.sin(time * 2.1 + 1.4) * 0.1;

    const shadowScale = 1 - (bounceOffset + Math.sin(time * 1.45) * 0.12) * 0.18;
    contactShadow.scale.set(shadowScale, shadowScale, 1);
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((tex) => tex.dispose());
  };

  return {
    root,
    stack,
    topAssembly,
    bottomAssembly,
    jamCore,
    primaryRing,
    secondaryRing,
    satelliteGroup,
    contactShadow,
    raycastTargets,
    update,
    dispose,
  };
}
