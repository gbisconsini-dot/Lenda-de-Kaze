import * as THREE from 'three';

const KATANA_MIN_Y = -0.12;
const KATANA_MAX_Y = 1.226;
const KATANA_SPAN_Y = KATANA_MAX_Y - KATANA_MIN_Y;

/**
 * Re-projects the katana mesh's UV coordinates cleanly along its length (U)
 * and edge-to-spine cross section (V) so the pommel, wrapped grip, tsuba guard,
 * brass habaki collar, and tempered anime blade each receive dedicated artwork.
 */
export function remapKatanaUVs(geometry: THREE.BufferGeometry): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return;

  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const u = THREE.MathUtils.clamp((y - KATANA_MIN_Y) / KATANA_SPAN_Y, 0.002, 0.998);
    // Map blade cross-section (-Z cutting edge -> +Z spine) into V [0.05..0.95]
    // For the wide oval guard (y in [0.077..0.106]), map radial angle cleanly for gold rim variation
    let v: number;
    if (y >= 0.076 && y <= 0.106 && (Math.abs(x) > 0.014 || Math.abs(z) > 0.024)) {
      const radial = Math.min(1, Math.hypot(x / 0.05, z / 0.09));
      v = THREE.MathUtils.clamp(0.15 + radial * 0.7, 0.05, 0.95);
    } else {
      v = THREE.MathUtils.clamp((z + 0.022) / 0.044, 0.05, 0.95);
    }

    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Paints a 512x512 stylized cel-shaded anime katana texture matching the remapped UV bands.
 */
export function createKatanaAnimeTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const uToX = (u: number) => Math.round(u * width);

  // 1. Kashira pommel cap (U: 0.000 .. 0.016)
  const xPommelEnd = uToX(0.016);
  const pommelGrad = ctx.createLinearGradient(0, 0, 0, height);
  pommelGrad.addColorStop(0, '#f3ca6b');
  pommelGrad.addColorStop(0.5, '#d49d35');
  pommelGrad.addColorStop(1, '#8a5d1b');
  ctx.fillStyle = pommelGrad;
  ctx.fillRect(0, 0, xPommelEnd, height);

  // 2. Tsuka wrapped hilt (U: 0.016 .. 0.146)
  const xGripEnd = uToX(0.146);
  ctx.fillStyle = '#1f263b';
  ctx.fillRect(xPommelEnd, 0, xGripEnd - xPommelEnd, height);

  // Crimson-burgundy diamond tsuka-ito cord wrap pattern
  ctx.strokeStyle = '#9e2a3b';
  ctx.lineWidth = 7;
  const stepX = 11;
  for (let x = xPommelEnd - 10; x < xGripEnd + 10; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stepX * 1.4, height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + stepX * 1.4, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Subtle gold menuki ornament dots along the center of the grip
  ctx.fillStyle = '#ebba52';
  for (let gx = xPommelEnd + 16; gx < xGripEnd - 10; gx += 22) {
    ctx.beginPath();
    ctx.arc(gx, height * 0.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Tsuba crossguard (U: 0.146 .. 0.172)
  const xGuardEnd = uToX(0.172);
  const guardGrad = ctx.createLinearGradient(0, 0, 0, height);
  guardGrad.addColorStop(0, '#59411b');
  guardGrad.addColorStop(0.25, '#e8b954');
  guardGrad.addColorStop(0.55, '#2b3248');
  guardGrad.addColorStop(0.82, '#d8a23c');
  guardGrad.addColorStop(1, '#4a3514');
  ctx.fillStyle = guardGrad;
  ctx.fillRect(xGripEnd, 0, xGuardEnd - xGripEnd, height);

  // Crisp metallic gold rim line on tsuba
  ctx.fillStyle = '#ffe08a';
  ctx.fillRect(xGripEnd, Math.round(height * 0.78), xGuardEnd - xGripEnd, 14);

  // 4. Habaki blade collar (U: 0.172 .. 0.186)
  const xHabakiEnd = uToX(0.186);
  const habakiGrad = ctx.createLinearGradient(0, 0, 0, height);
  habakiGrad.addColorStop(0, '#ffe394');
  habakiGrad.addColorStop(0.5, '#d69f38');
  habakiGrad.addColorStop(1, '#7d5518');
  ctx.fillStyle = habakiGrad;
  ctx.fillRect(xGuardEnd, 0, xHabakiEnd - xGuardEnd, height);

  // 5. Nagasa katana blade (U: 0.186 .. 1.000)
  // Note: Canvas Y=0 is UV V=1 (+Z spine `mune`), Canvas Y=height is UV V=0 (-Z cutting edge `ha`)
  const bladeGrad = ctx.createLinearGradient(0, 0, 0, height);
  bladeGrad.addColorStop(0.0, '#46546e'); // Dark gunmetal spine (`mune`)
  bladeGrad.addColorStop(0.32, '#7d8fae'); // Mid spine bevel
  bladeGrad.addColorStop(0.42, '#c8d6eb'); // Crisp shinogi ridge highlight
  bladeGrad.addColorStop(0.68, '#b6c9e4'); // Steel body
  bladeGrad.addColorStop(0.76, '#eef6ff'); // Hamon bright temper glow
  bladeGrad.addColorStop(1.0, '#ffffff'); // Razor ice-white cutting edge (`ha`)
  ctx.fillStyle = bladeGrad;
  ctx.fillRect(xHabakiEnd, 0, width - xHabakiEnd, height);

  // Wavy anime hamon temper line along the lower blade
  ctx.beginPath();
  const baseHamonY = height * 0.72;
  ctx.moveTo(xHabakiEnd, height);
  ctx.lineTo(xHabakiEnd, baseHamonY);
  for (let x = xHabakiEnd; x <= width; x += 6) {
    const wave = Math.sin((x - xHabakiEnd) * 0.14) * 10 + Math.cos((x - xHabakiEnd) * 0.06) * 5;
    ctx.lineTo(x, baseHamonY + wave);
  }
  ctx.lineTo(width, height);
  ctx.closePath();

  const hamonFill = ctx.createLinearGradient(0, baseHamonY - 12, 0, height);
  hamonFill.addColorStop(0, 'rgba(225, 244, 255, 0.88)');
  hamonFill.addColorStop(0.4, 'rgba(244, 251, 255, 0.96)');
  hamonFill.addColorStop(1, 'rgba(255, 255, 255, 1)');
  ctx.fillStyle = hamonFill;
  ctx.fill();

  // Sharp shinogi-ji ridge line separating dark spine from steel bevel
  ctx.fillStyle = '#eef5ff';
  ctx.fillRect(xHabakiEnd, Math.round(height * 0.41), width - xHabakiEnd, 4);

  // Subtle dark ink boundary between habaki and blade
  ctx.fillStyle = '#252c40';
  ctx.fillRect(xHabakiEnd - 2, 0, 3, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
