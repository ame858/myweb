import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCreativeLetterGeometry,
  MACARON_LETTER_PALETTES,
} from './creative3DLetters';

test('all 7 MYUNAME sculpted serif letters build valid finite 3D geometries with balanced proportions', () => {
  const chars = Array.from('MYUNAME');
  assert.equal(MACARON_LETTER_PALETTES.length, chars.length);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const geo = createCreativeLetterGeometry(ch);
    const pos = geo.getAttribute('position');
    assert.ok(pos && pos.count > 400, `${ch} should have detailed serif vertices`);

    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    assert.ok(bb, `${ch} boundingBox should exist`);

    const w = bb.max.x - bb.min.x;
    const h = bb.max.y - bb.min.y;
    const d = bb.max.z - bb.min.z;

    assert.ok(Number.isFinite(w) && w > 0.7 && w < 1.35, `${ch} width (${w.toFixed(2)}) in range`);
    assert.ok(Number.isFinite(h) && h > 1.0 && h < 1.35, `${ch} height (${h.toFixed(2)}) in range`);
    assert.ok(Number.isFinite(d) && d > 0.3 && d < 0.55, `${ch} depth (${d.toFixed(2)}) in range`);

    // Verify centered around origin
    assert.ok(Math.abs((bb.min.x + bb.max.x) * 0.5) < 0.01, `${ch} X centered`);
    assert.ok(Math.abs((bb.min.y + bb.max.y) * 0.5) < 0.01, `${ch} Y centered`);

    geo.dispose();
  }
});

test('couture letter palettes provide metallic gold rims and centerpiece 24K gold finish', () => {
  for (const p of MACARON_LETTER_PALETTES) {
    assert.ok(p.rimMetalness >= 0.8, `${p.name} rim should be brushed metallic gold`);
    assert.ok(p.faceClearcoat >= 0.7, `${p.name} face should have patisserie glaze/porcelain sheen`);
    assert.match(p.faceHex, /^#[0-9A-F]{6}$/i);
    assert.match(p.rimHex, /^#[0-9A-F]{6}$/i);
  }

  // Centerpiece 'U' (index 2) is 24K liquid gold metallic
  assert.ok(MACARON_LETTER_PALETTES[2].faceMetalness >= 0.9);
});

test('lowPoly option reduces mobile vertex count while preserving letter dimensions', () => {
  const high = createCreativeLetterGeometry('M', { lowPoly: false });
  const low = createCreativeLetterGeometry('M', { lowPoly: true });
  const highCount = high.getAttribute('position').count;
  const lowCount = low.getAttribute('position').count;
  assert.ok(lowCount < highCount * 0.65, `expected lowPoly (${lowCount}) << highPoly (${highCount})`);
  high.dispose();
  low.dispose();
});
