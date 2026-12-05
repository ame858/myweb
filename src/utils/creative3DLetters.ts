import * as THREE from 'three';

export interface LetterMaterialPalette {
  name: string;
  faceHex: string;
  rimHex: string;
  faceRoughness: number;
  faceMetalness: number;
  faceClearcoat: number;
  faceIridescence: number;
  rimRoughness: number;
  rimMetalness: number;
  rimEmissiveHex: string;
}

/**
 * Haute Patisserie Couture 3-Finish Material Ensemble for MYUNAME:
 * - Mirror-Glaze Espresso Ganache (#3F231C) + Brushed 24K Champagne-Gold Rim
 * - Hokkaido Butter-Cream Porcelain (#FBF0DF) + Brushed Rose/Champagne-Gold Rim
 * - 24K Liquid Gold-Leaf Centerpiece ('U') & Rose-Berry Caramel Glaze ('A')
 */
export const MACARON_LETTER_PALETTES: LetterMaterialPalette[] = [
  {
    name: 'Espresso Ganache × 24K Gold',
    faceHex: '#3F231C',
    rimHex: '#E5BC7C',
    faceRoughness: 0.13,
    faceMetalness: 0.06,
    faceClearcoat: 1.0,
    faceIridescence: 0.26,
    rimRoughness: 0.2,
    rimMetalness: 0.88,
    rimEmissiveHex: '#7A5226',
  }, // M
  {
    name: 'Hokkaido Butter-Cream Porcelain × Champagne Gold',
    faceHex: '#FBF0DF',
    rimHex: '#DFB47A',
    faceRoughness: 0.17,
    faceMetalness: 0.02,
    faceClearcoat: 0.88,
    faceIridescence: 0.14,
    rimRoughness: 0.22,
    rimMetalness: 0.86,
    rimEmissiveHex: '#704B22',
  }, // Y
  {
    name: '24K Liquid Gold-Leaf Centerpiece',
    faceHex: '#E9BE78',
    rimHex: '#FFF0CC',
    faceRoughness: 0.16,
    faceMetalness: 0.92,
    faceClearcoat: 0.72,
    faceIridescence: 0.18,
    rimRoughness: 0.22,
    rimMetalness: 0.82,
    rimEmissiveHex: '#8C6328',
  }, // U
  {
    name: 'Roasted Espresso Ganache × Rose Gold',
    faceHex: '#472820',
    rimHex: '#E4B08E',
    faceRoughness: 0.13,
    faceMetalness: 0.06,
    faceClearcoat: 1.0,
    faceIridescence: 0.26,
    rimRoughness: 0.2,
    rimMetalness: 0.88,
    rimEmissiveHex: '#784630',
  }, // N
  {
    name: 'Rose-Berry Caramel Glaze × Champagne Gold',
    faceHex: '#D96776',
    rimHex: '#E8C088',
    faceRoughness: 0.14,
    faceMetalness: 0.08,
    faceClearcoat: 0.98,
    faceIridescence: 0.34,
    rimRoughness: 0.2,
    rimMetalness: 0.86,
    rimEmissiveHex: '#7A4248',
  }, // A
  {
    name: 'Hokkaido Butter-Cream Porcelain × Rose Gold',
    faceHex: '#F9ECDA',
    rimHex: '#E1AD8C',
    faceRoughness: 0.17,
    faceMetalness: 0.02,
    faceClearcoat: 0.88,
    faceIridescence: 0.14,
    rimRoughness: 0.22,
    rimMetalness: 0.86,
    rimEmissiveHex: '#6F4632',
  }, // M
  {
    name: 'Dark Cocoa Mirror Glaze × 24K Gold',
    faceHex: '#3D211A',
    rimHex: '#E7BE7D',
    faceRoughness: 0.13,
    faceMetalness: 0.06,
    faceClearcoat: 1.0,
    faceIridescence: 0.28,
    rimRoughness: 0.19,
    rimMetalness: 0.89,
    rimEmissiveHex: '#7C5427',
  }, // E
];

type Pt2 = [number, number];

/**
 * Converts a closed polygon vertex list into a THREE.Path with smooth bracketed
 * quadratic-Bezier fillets (yielding Fraunces-like sculpted editorial serif curves).
 */
function createRoundedPolygonPath(
  points: Pt2[],
  radius: number,
  wantCCW: boolean
): THREE.Path {
  const vecs = points.map(([x, y]) => new THREE.Vector2(x, y));
  const isCW = THREE.ShapeUtils.isClockWise(vecs);
  if ((wantCCW && isCW) || (!wantCCW && !isCW)) {
    vecs.reverse();
  }

  const path = new THREE.Path();
  const n = vecs.length;

  for (let i = 0; i < n; i++) {
    const prev = vecs[(i - 1 + n) % n];
    const curr = vecs[i];
    const next = vecs[(i + 1) % n];

    const vPrev = new THREE.Vector2().subVectors(prev, curr);
    const vNext = new THREE.Vector2().subVectors(next, curr);
    const lenPrev = vPrev.length();
    const lenNext = vNext.length();

    const r = Math.min(radius, lenPrev * 0.44, lenNext * 0.44);
    if (r <= 0.001) {
      if (i === 0) path.moveTo(curr.x, curr.y);
      else path.lineTo(curr.x, curr.y);
      continue;
    }

    const startPt = vPrev.normalize().multiplyScalar(r).add(curr);
    const endPt = vNext.normalize().multiplyScalar(r).add(curr);

    if (i === 0) {
      path.moveTo(startPt.x, startPt.y);
    } else {
      path.lineTo(startPt.x, startPt.y);
    }
    path.quadraticCurveTo(curr.x, curr.y, endPt.x, endPt.y);
  }

  path.closePath();
  return path;
}

function shapeFromPolygon(
  outer: Pt2[],
  radius = 0.036,
  holes: Array<{ pts: Pt2[]; radius?: number }> = []
): THREE.Shape {
  const outerPath = createRoundedPolygonPath(outer, radius, true);
  const shape = new THREE.Shape(outerPath.getPoints(8));

  for (const h of holes) {
    const holePath = createRoundedPolygonPath(h.pts, h.radius ?? radius * 0.72, false);
    shape.holes.push(holePath);
  }
  return shape;
}

/**
 * Sculpted Editorial Serif 'U' — high-contrast left/right stems, bracketed top serifs,
 * and a plush teardrop-balanced elliptical bowl.
 */
function createSerifUShape(): THREE.Shape {
  const outerPts: Pt2[] = [
    // Left top bracketed serif
    [-0.5, 0.56],
    [-0.5, 0.43],
    [-0.41, 0.4],
    [-0.41, -0.05],
  ];

  const outerArcSteps = 22;
  for (let i = 1; i < outerArcSteps; i++) {
    const a = Math.PI + (i / outerArcSteps) * Math.PI;
    outerPts.push([Math.cos(a) * 0.41, -0.05 + Math.sin(a) * 0.51]);
  }

  // Right stem + right top bracketed serif (slightly sleeker right stem for editorial contrast)
  outerPts.push(
    [0.41, -0.05],
    [0.41, 0.4],
    [0.5, 0.43],
    [0.5, 0.56],
    [0.12, 0.56],
    [0.12, 0.43],
    [0.21, 0.4],
    [0.21, -0.03]
  );

  const innerArcSteps = 18;
  for (let i = 1; i < innerArcSteps; i++) {
    const a = Math.PI * 2 - (i / innerArcSteps) * Math.PI;
    outerPts.push([Math.cos(a) * 0.18 - 0.015, -0.03 + Math.sin(a) * 0.29]);
  }

  // Left inner stem + left top inner serif
  outerPts.push([-0.16, -0.03], [-0.16, 0.4], [-0.08, 0.43], [-0.08, 0.56]);

  return shapeFromPolygon(outerPts, 0.034);
}

function createSerifOShape(): THREE.Shape {
  const outerPts: Pt2[] = [];
  const steps = 32;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    outerPts.push([Math.cos(a) * 0.47, Math.sin(a) * 0.56]);
  }
  const holePts: Pt2[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    holePts.push([Math.cos(a) * 0.19, Math.sin(a) * 0.34]);
  }
  return shapeFromPolygon(outerPts, 0.02, [{ pts: holePts, radius: 0.02 }]);
}

/**
 * Sculpted Parisian Patisserie Serif Glyph Library (inspired by Fraunces Soft & SWEET ATTITUDE).
 * Every glyph features flared bracketed serifs and authentic thick/thin editorial stroke contrast.
 */
function getCreativeGlyphShape(rawChar: string): THREE.Shape {
  const ch = rawChar.toUpperCase();

  switch (ch) {
    case 'M':
      return shapeFromPolygon(
        [
          // Bottom-left flared serif foot
          [-0.56, -0.56],
          [-0.17, -0.56],
          [-0.17, -0.43],
          [-0.27, -0.4],
          [-0.27, 0.13],
          // Center V apex dipping elegantly
          [0, -0.34],
          [0.24, 0.13],
          [0.24, -0.4],
          [0.14, -0.43],
          [0.14, -0.56],
          // Bottom-right flared serif foot
          [0.56, -0.56],
          [0.56, -0.43],
          [0.47, -0.4],
          [0.47, 0.4],
          [0.56, 0.43],
          [0.56, 0.56],
          // Top-right serif into thick-thin V valley
          [0.23, 0.56],
          [0, 0.06],
          [-0.23, 0.56],
          // Top-left flared serif
          [-0.56, 0.56],
          [-0.56, 0.43],
          [-0.47, 0.4],
          [-0.47, -0.4],
          [-0.56, -0.43],
        ],
        0.032
      );

    case 'Y':
      return shapeFromPolygon(
        [
          // Sculpted pedestal serif base
          [-0.28, -0.56],
          [0.28, -0.56],
          [0.28, -0.43],
          [0.14, -0.39],
          [0.14, -0.02],
          // Flared right chalice arm + top-right editorial serif
          [0.44, 0.4],
          [0.54, 0.43],
          [0.54, 0.56],
          [0.16, 0.56],
          [0.16, 0.43],
          [0.24, 0.4],
          [0.02, 0.08],
          // Flared left chalice arm + top-left editorial serif (richer weight on left stroke)
          [-0.2, 0.4],
          [-0.12, 0.43],
          [-0.12, 0.56],
          [-0.54, 0.56],
          [-0.54, 0.43],
          [-0.44, 0.4],
          [-0.14, -0.02],
          [-0.14, -0.39],
          [-0.28, -0.43],
        ],
        0.034
      );

    case 'U':
      return createSerifUShape();

    case 'N':
      return shapeFromPolygon(
        [
          // Bottom-left serif
          [-0.52, -0.56],
          [-0.13, -0.56],
          [-0.13, -0.43],
          [-0.23, -0.4],
          [-0.23, 0.16],
          // Bold editorial diagonal meeting bottom-right
          [0.25, -0.56],
          [0.44, -0.56],
          [0.44, 0.4],
          [0.53, 0.43],
          [0.53, 0.56],
          // Top-right serif
          [0.15, 0.56],
          [0.15, 0.43],
          [0.25, 0.4],
          [0.25, -0.14],
          // Top-left diagonal crest + serif
          [-0.21, 0.56],
          [-0.52, 0.56],
          [-0.52, 0.43],
          [-0.42, 0.4],
          [-0.42, -0.4],
          [-0.52, -0.43],
        ],
        0.032
      );

    case 'A':
      return shapeFromPolygon(
        [
          // Left flared editorial foot serif
          [-0.54, -0.56],
          [-0.15, -0.56],
          [-0.15, -0.43],
          [-0.24, -0.4],
          [-0.18, -0.24],
          [0.16, -0.24],
          [0.22, -0.4],
          [0.13, -0.43],
          [0.13, -0.56],
          // Right flared editorial foot serif
          [0.54, -0.56],
          [0.54, -0.43],
          [0.45, -0.4],
          // Tapered couture apex
          [0.12, 0.56],
          [-0.12, 0.56],
          [-0.45, -0.4],
          [-0.54, -0.43],
        ],
        0.032,
        [
          {
            pts: [
              [0, 0.25],
              [-0.12, -0.08],
              [0.12, -0.08],
            ],
            radius: 0.026,
          },
        ]
      );

    case 'E':
      return shapeFromPolygon(
        [
          // Left spine + lower serif + flared bottom beak
          [-0.48, -0.56],
          [0.46, -0.56],
          [0.48, -0.24],
          [0.34, -0.24],
          [0.27, -0.41],
          [-0.14, -0.41],
          [-0.14, -0.08],
          // Center tongue with delicate vertical serif beak
          [0.21, -0.08],
          [0.24, -0.17],
          [0.35, -0.17],
          [0.35, 0.17],
          [0.24, 0.17],
          [0.21, 0.08],
          [-0.14, 0.08],
          [-0.14, 0.41],
          // Upper arm + flared top beak
          [0.27, 0.41],
          [0.34, 0.24],
          [0.48, 0.24],
          [0.46, 0.56],
          [-0.48, 0.56],
          [-0.48, 0.43],
          [-0.38, 0.4],
          [-0.38, -0.4],
          [-0.48, -0.43],
        ],
        0.028
      );

    case 'O':
      return createSerifOShape();

    case 'L':
      return shapeFromPolygon(
        [
          [-0.44, -0.56],
          [0.44, -0.56],
          [0.46, -0.24],
          [0.32, -0.24],
          [0.25, -0.4],
          [-0.1, -0.4],
          [-0.1, 0.4],
          [0.0, 0.43],
          [0.0, 0.56],
          [-0.44, 0.56],
          [-0.44, 0.43],
          [-0.34, 0.4],
          [-0.34, -0.4],
          [-0.44, -0.43],
        ],
        0.03
      );

    case 'I':
      return shapeFromPolygon(
        [
          [-0.28, -0.56],
          [0.28, -0.56],
          [0.28, -0.43],
          [0.14, -0.4],
          [0.14, 0.4],
          [0.28, 0.43],
          [0.28, 0.56],
          [-0.28, 0.56],
          [-0.28, 0.43],
          [-0.14, 0.4],
          [-0.14, -0.4],
          [-0.28, -0.43],
        ],
        0.032
      );

    case 'T':
      return shapeFromPolygon(
        [
          [-0.28, -0.56],
          [0.28, -0.56],
          [0.28, -0.43],
          [0.14, -0.4],
          [0.14, 0.4],
          [0.34, 0.4],
          [0.4, 0.24],
          [0.52, 0.24],
          [0.5, 0.56],
          [-0.5, 0.56],
          [-0.52, 0.24],
          [-0.4, 0.24],
          [-0.34, 0.4],
          [-0.14, 0.4],
          [-0.14, -0.4],
          [-0.28, -0.43],
        ],
        0.03
      );

    default:
      return shapeFromPolygon(
        [
          [-0.34, -0.52],
          [0.34, -0.52],
          [0.34, 0.52],
          [-0.34, 0.52],
        ],
        0.12
      );
  }
}

export interface CreativeLetterGeometryOptions {
  /** Use lower bevel & curve tessellation on mobile GPUs for smooth 60fps */
  lowPoly?: boolean;
}

/**
 * Builds a jewel-beveled sculpted Parisian Patisserie Serif 3D ExtrudeGeometry.
 * Material group 0 = sculpted face (Espresso Glaze / Butter-Cream Porcelain / 24K Gold / Rose Glaze),
 * Material group 1 = brushed Champagne-Gold / Rose-Gold metallic extrusion bevel & rim.
 */
export function createCreativeLetterGeometry(
  char: string,
  options?: CreativeLetterGeometryOptions
): THREE.ExtrudeGeometry {
  const shape = getCreativeGlyphShape(char);
  const lowPoly = Boolean(options?.lowPoly);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.082,
    bevelSize: 0.044,
    bevelSegments: lowPoly ? 2 : 5,
    curveSegments: lowPoly ? 6 : 12,
    steps: 1,
  });

  geo.center();
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
