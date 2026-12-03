import * as THREE from 'three';

export interface LetterMaterialPalette {
  faceHex: string;
  rimHex: string;
}

export const MACARON_LETTER_PALETTES: LetterMaterialPalette[] = [
  { faceHex: '#59362E', rimHex: '#FFF8F0' }, // M — Dark Cocoa Ganache + Vanilla Cream Rim
  { faceHex: '#96D392', rimHex: '#FFF9EF' }, // Y — French Pistachio + Vanilla Cream Rim
  { faceHex: '#683F34', rimHex: '#EEF8EC' }, // U — Roasted Espresso Cocoa + Pistachio Cream Rim
  { faceHex: '#A6DC9F', rimHex: '#FFF8F0' }, // N — Soft Pistachio + Vanilla Cream Rim
  { faceHex: '#4A342E', rimHex: '#FFF8F0' }, // A — Deep Dark Chocolate + Vanilla Cream Rim
  { faceHex: '#88C986', rimHex: '#FFF9EF' }, // M — Matcha Pistachio + Vanilla Cream Rim
  { faceHex: '#5C382F', rimHex: '#FFF8F0' }, // E — Caramel Cocoa + Vanilla Cream Rim
];

type Pt2 = [number, number];

/**
 * Converts a closed polygon vertex list into a THREE.Shape with smooth rounded corners
 * using quadratic Bezier curves at each corner.
 */
function createRoundedPolygonPath(
  points: Pt2[],
  radius: number,
  wantCCW: boolean
): THREE.Path {
  const vecs = points.map(([x, y]) => new THREE.Vector2(x, y));
  // Ensure expected winding direction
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

    const r = Math.min(radius, lenPrev * 0.42, lenNext * 0.42);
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
  radius = 0.065,
  holes: Array<{ pts: Pt2[]; radius?: number }> = []
): THREE.Shape {
  const outerPath = createRoundedPolygonPath(outer, radius, true);
  const shape = new THREE.Shape(outerPath.getPoints(96));

  for (const h of holes) {
    const holePath = createRoundedPolygonPath(h.pts, h.radius ?? radius * 0.75, false);
    shape.holes.push(holePath);
  }
  return shape;
}

function createUShape(): THREE.Shape {
  const outerPts: Pt2[] = [
    [-0.44, 0.55],
    [-0.44, -0.06],
  ];
  const outerArcSteps = 18;
  for (let i = 1; i < outerArcSteps; i++) {
    const a = Math.PI + (i / outerArcSteps) * Math.PI;
    outerPts.push([Math.cos(a) * 0.44, -0.06 + Math.sin(a) * 0.48]);
  }
  outerPts.push([0.44, -0.06], [0.44, 0.55], [0.16, 0.55], [0.16, -0.04]);

  const innerArcSteps = 14;
  for (let i = 1; i < innerArcSteps; i++) {
    const a = Math.PI * 2 - (i / innerArcSteps) * Math.PI;
    outerPts.push([Math.cos(a) * 0.16, -0.04 + Math.sin(a) * 0.2]);
  }
  outerPts.push([-0.16, -0.04], [-0.16, 0.55]);

  return shapeFromPolygon(outerPts, 0.05);
}

function createOShape(): THREE.Shape {
  const outerPts: Pt2[] = [];
  const steps = 28;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    outerPts.push([Math.cos(a) * 0.46, Math.sin(a) * 0.54]);
  }
  const holePts: Pt2[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    holePts.push([Math.cos(a) * 0.18, Math.sin(a) * 0.25]);
  }
  return shapeFromPolygon(outerPts, 0.02, [{ pts: holePts, radius: 0.02 }]);
}

function getCreativeGlyphShape(rawChar: string): THREE.Shape {
  const ch = rawChar.toUpperCase();

  switch (ch) {
    case 'M':
      return shapeFromPolygon(
        [
          [-0.52, -0.55],
          [-0.24, -0.55],
          [-0.24, 0.04],
          [0, -0.25],
          [0.24, 0.04],
          [0.24, -0.55],
          [0.52, -0.55],
          [0.52, 0.55],
          [0.25, 0.55],
          [0, 0.16],
          [-0.25, 0.55],
          [-0.52, 0.55],
        ],
        0.068
      );

    case 'Y':
      return shapeFromPolygon(
        [
          [-0.15, -0.55],
          [0.15, -0.55],
          [0.15, -0.02],
          [0.48, 0.55],
          [0.19, 0.55],
          [0, 0.15],
          [-0.19, 0.55],
          [-0.48, 0.55],
          [-0.15, -0.02],
        ],
        0.068
      );

    case 'U':
      return createUShape();

    case 'N':
      return shapeFromPolygon(
        [
          [-0.46, -0.55],
          [-0.19, -0.55],
          [-0.19, 0.06],
          [0.18, -0.55],
          [0.46, -0.55],
          [0.46, 0.55],
          [0.19, 0.55],
          [0.19, -0.06],
          [-0.18, 0.55],
          [-0.46, 0.55],
        ],
        0.065
      );

    case 'A':
      return shapeFromPolygon(
        [
          [-0.48, -0.55],
          [-0.2, -0.55],
          [-0.13, -0.34],
          [0.13, -0.34],
          [0.2, -0.55],
          [0.48, -0.55],
          [0.21, 0.55],
          [-0.21, 0.55],
        ],
        0.075,
        [
          {
            pts: [
              [0, 0.24],
              [-0.1, -0.08],
              [0.1, -0.08],
            ],
            radius: 0.045,
          },
        ]
      );

    case 'E':
      return shapeFromPolygon(
        [
          [-0.42, -0.55],
          [0.42, -0.55],
          [0.42, -0.28],
          [-0.14, -0.28],
          [-0.14, -0.13],
          [0.32, -0.13],
          [0.32, 0.13],
          [-0.14, 0.13],
          [-0.14, 0.28],
          [0.42, 0.28],
          [0.42, 0.55],
          [-0.42, 0.55],
        ],
        0.058
      );

    case 'O':
      return createOShape();

    case 'L':
      return shapeFromPolygon(
        [
          [-0.38, -0.55],
          [0.38, -0.55],
          [0.38, -0.26],
          [-0.1, -0.26],
          [-0.1, 0.55],
          [-0.38, 0.55],
        ],
        0.06
      );

    case 'I':
      return shapeFromPolygon(
        [
          [-0.17, -0.55],
          [0.17, -0.55],
          [0.17, 0.55],
          [-0.17, 0.55],
        ],
        0.08
      );

    case 'T':
      return shapeFromPolygon(
        [
          [-0.15, -0.55],
          [0.15, -0.55],
          [0.15, 0.26],
          [0.44, 0.26],
          [0.44, 0.55],
          [-0.44, 0.55],
          [-0.44, 0.26],
          [-0.15, 0.26],
        ],
        0.06
      );

    default:
      // Rounded chubby lozenge fallback for unsupported punctuation/glyphs
      return shapeFromPolygon(
        [
          [-0.34, -0.52],
          [0.34, -0.52],
          [0.34, 0.52],
          [-0.34, 0.52],
        ],
        0.16
      );
  }
}

/**
 * Builds a thick, plush, glossy-beveled 3D ExtrudeGeometry for a single uppercase glyph.
 * Material group 0 = glossy sugar cap (front/back), Material group 1 = creamy extruded thickness rim.
 */
export function createCreativeLetterGeometry(char: string): THREE.ExtrudeGeometry {
  const shape = getCreativeGlyphShape(char);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.085,
    bevelSegments: 7,
    curveSegments: 20,
    steps: 1,
  });

  geo.center();
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
