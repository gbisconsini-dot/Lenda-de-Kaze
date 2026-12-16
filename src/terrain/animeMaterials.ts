import * as THREE from 'three';

export interface AnimeTextureBundle {
  gradientMap: THREE.DataTexture;
  grassMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  bladeMap: THREE.CanvasTexture;
}

export interface WindShaderUniforms {
  uTime: { value: number };
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
}

function createCanvasRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 4-step anime cel-shading ramp.
 * Shadows stay bright and colorful (min 138/255) for soft anime illumination.
 */
export function createToonGradientMap(): THREE.DataTexture {
  const bands = new Uint8Array([118, 162, 208, 255]);
  const tex = new THREE.DataTexture(bands, bands.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Seamless 512x512 hand-painted anime meadow texture with directional gouache strokes
 * and vibrant emerald-to-chartreuse color variety (no blurry circular spots).
 */
export function createAnimeGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createCanvasRng(2026);

  // Rich, cheerful base meadow green
  ctx.fillStyle = '#68cf4c';
  ctx.fillRect(0, 0, size, size);

  // Soft broad painterly sweeps (low opacity, wide ellipses so tiling stays smooth)
  const washColors = ['#7be054', '#58be49', '#88e75f', '#4eb254'];
  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 55 + rng() * 75;
    const ry = 28 + rng() * 44;
    const rot = (rng() - 0.5) * 0.45;
    const col = washColors[Math.floor(rng() * washColors.length)];

    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const px = x + ox;
        const py = y + oy;
        if (px < -150 || px > size + 150 || py < -150 || py > size + 150) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Stylized anime grass blade brush flecks wrapped seamlessly across edges
  const strokeColors = ['#a5f264', '#48a94e', '#8ce85c', '#bbf77a', '#55bd4c'];
  for (let i = 0; i < 920; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 8 + rng() * 14;
    const width = 1.8 + rng() * 2.4;
    const tilt = (rng() - 0.5) * 0.55;
    const col = strokeColors[Math.floor(rng() * strokeColors.length)];

    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const px = x + ox;
        const py = y + oy;
        if (px < -24 || px > size + 24 || py < -24 || py > size + 24) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(tilt);
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.42 + rng() * 0.32;
        ctx.beginPath();
        ctx.ellipse(0, 0, width * 0.5, len * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Tiny painted clover speckles for close-up charm
  for (let i = 0; i < 110; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const col = rng() < 0.72 ? '#bdf77e' : '#e3fcae';
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const px = x + ox;
        const py = y + oy;
        if (px < -10 || px > size + 10 || py < -10 || py > size + 10) continue;
        ctx.save();
        ctx.globalAlpha = 0.48;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, 1.8 + rng() * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Seamless 512x512 anime-painted stone texture with pastel slate-lavender facets
 * and soft moss flecks.
 */
export function createAnimeRockTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createCanvasRng(4096);

  ctx.fillStyle = '#9aa3bd';
  ctx.fillRect(0, 0, size, size);

  const rockWashes = ['#aeb6cf', '#838ca8', '#bcc3da', '#77819c', '#9da8c4'];
  for (let i = 0; i < 95; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 28 + rng() * 64;
    const ry = 18 + rng() * 44;
    const rot = rng() * Math.PI;
    const col = rockWashes[Math.floor(rng() * rockWashes.length)];

    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const px = x + ox;
        const py = y + oy;
        if (px < -90 || px > size + 90 || py < -90 || py > size + 90) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.globalAlpha = 0.28 + rng() * 0.22;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Crisp painterly chisel lines & mineral flecks
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 14 + rng() * 34;
    const rot = (rng() - 0.5) * 0.9;
    const isHighlight = rng() < 0.55;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = isHighlight ? '#d3d9eb' : '#656e88';
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 2 + rng() * 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.lineTo(len * 0.5, (rng() - 0.5) * 6);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle green moss dabs
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#7cd164';
    ctx.beginPath();
    ctx.arc(x, y, 5 + rng() * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Vertical painterly gradient texture for stylized grass tufts.
 */
export function createGrassBladeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, '#3a9b56');
  grad.addColorStop(0.42, '#62cc4f');
  grad.addColorStop(0.8, '#90eb5d');
  grad.addColorStop(1.0, '#c3f77d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

export function createAnimeTextureBundle(maxAnisotropy: number): AnimeTextureBundle {
  return {
    gradientMap: createToonGradientMap(),
    grassMap: createAnimeGrassTexture(maxAnisotropy),
    rockMap: createAnimeRockTexture(maxAnisotropy),
    bladeMap: createGrassBladeTexture(maxAnisotropy),
  };
}

/**
 * Enhances a MeshToonMaterial with gentle anime Fresnel rim light
 * and optional vertex breeze sway for grass tufts & wildflowers.
 */
export function applyAnimeToonEnhancement(
  material: THREE.MeshToonMaterial,
  sharedUniforms: WindShaderUniforms,
  options: { windStrength: number; rimMultiplier?: number },
): void {
  const { windStrength, rimMultiplier = 1.0 } = options;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uRimColor = sharedUniforms.uRimColor;
    shader.uniforms.uRimStrength = sharedUniforms.uRimStrength;

    if (windStrength > 0) {
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float swayPhase = position.x * 1.9 + position.z * 1.7;
          #ifdef USE_INSTANCING
            swayPhase += instanceMatrix[3][0] * 0.45 + instanceMatrix[3][2] * 0.37;
          #endif
          float tipFactor = clamp(position.y, 0.0, 1.5);
          float gust = sin(uTime * 1.9 + swayPhase) * 0.65 + sin(uTime * 3.1 + swayPhase * 1.7) * 0.35;
          transformed.x += gust * tipFactor * tipFactor * ${windStrength.toFixed(4)};
          transformed.z += cos(uTime * 1.5 + swayPhase * 0.8) * tipFactor * tipFactor * ${(windStrength * 0.55).toFixed(4)};
          `,
        );
    }

    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimStrength;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 viewDirAnime = normalize(vViewPosition);
        float rimAnime = pow(1.0 - clamp(dot(viewDirAnime, normal), 0.0, 1.0), 3.2);
        outgoingLight += uRimColor * rimAnime * uRimStrength * ${rimMultiplier.toFixed(3)};
        #include <opaque_fragment>
        `,
      );
  };
  material.customProgramCacheKey = () => `anime-toon-${windStrength}-${rimMultiplier}`;
}

export interface SkyDomeUniforms {
  uTopColor: { value: THREE.Color };
  uMidColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uCloudColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunGlowColor: { value: THREE.Color };
  uNightAmount: { value: number };
  uMoonDir: { value: THREE.Vector3 };
  uMoonColor: { value: THREE.Color };
  uTime: { value: number };
}

/**
 * Procedural anime gradient sky dome with soft drifting cumulus bands.
 */
export function createAnimeSkyMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: SkyDomeUniforms;
} {
  const uniforms: SkyDomeUniforms = {
    uTopColor: { value: new THREE.Color('#5fb2f7') },
    uMidColor: { value: new THREE.Color('#97d9ff') },
    uHorizonColor: { value: new THREE.Color('#e6f7ff') },
    uCloudColor: { value: new THREE.Color('#ffffff') },
    uSunDir: { value: new THREE.Vector3(0.55, 0.45, -0.7).normalize() },
    uSunGlowColor: { value: new THREE.Color('#fff4cc') },
    uNightAmount: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(-0.52, 0.46, -0.72).normalize() },
    uMoonColor: { value: new THREE.Color('#fff0c8') },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uCloudColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform float uNightAmount;
      uniform vec3 uMoonDir;
      uniform vec3 uMoonColor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbmCloud(vec2 p) {
        float v = 0.0;
        v += 0.55 * noise2D(p);
        v += 0.30 * noise2D(p * 2.07 + 1.3);
        v += 0.15 * noise2D(p * 4.11 + 2.7);
        return v;
      }

      float constellationStroke(vec2 p, vec2 a, vec2 b, float progress, float segmentIndex, float segmentCount) {
        vec2 ab = b - a;
        float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.00001), 0.0, 1.0);
        float localProgress = clamp(progress * segmentCount - segmentIndex, 0.0, 1.0);
        float drawMask = 1.0 - smoothstep(localProgress - 0.018, localProgress + 0.018, t);
        vec2 delta = p - (a + ab * t);
        delta.x *= 0.82;
        float distanceToLine = length(delta);
        float lineCore = 1.0 - smoothstep(0.003, 0.01, distanceToLine);
        float lineHalo = (1.0 - smoothstep(0.01, 0.045, distanceToLine)) * 0.34;
        float lineMask = lineCore + lineHalo;
        return lineMask * drawMask * step(0.001, localProgress);
      }

      float constellationNode(vec2 p, vec2 point) {
        vec2 delta = (p - point) * vec2(0.82, 1.0);
        float d = length(delta);
        float core = 1.0 - smoothstep(0.006, 0.018, d);
        float halo = 1.0 - smoothstep(0.018, 0.065, d);
        return core + halo * 0.28;
      }

      float constellationNodeReveal(vec2 p, vec2 point, float progress, float revealAt) {
        float reveal = smoothstep(revealAt - 0.04, revealAt + 0.02, progress);
        return constellationNode(p, point) * reveal;
      }

      float constellationEnvelope(float phase) {
        return smoothstep(0.0, 0.24, phase) * (1.0 - smoothstep(3.75, 4.55, phase));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uTopColor, smoothstep(0.24, 0.88, h));

        // Soft warm anime sun halo, smoothly replaced by the night sky
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float dayAmount = 1.0 - uNightAmount;
        sky += uSunGlowColor * pow(sunDot, 10.0) * 0.32 * dayAmount;
        sky += uSunGlowColor * smoothstep(0.996, 0.9995, sunDot) * 0.55 * dayAmount;

        // Stylized cel-stepped cumulus clouds near the horizon/mid-sky
        float az = atan(dir.z, dir.x);
        vec2 cloudUv = vec2(az * 2.6 + uTime * 0.012, h * 7.5);
        float cNoise = fbmCloud(cloudUv);
        float bandMask = smoothstep(0.04, 0.15, h) * (1.0 - smoothstep(0.28, 0.55, h));
        float cloudShape = smoothstep(0.52, 0.58, cNoise * bandMask + bandMask * 0.25);
        float cloudHighlight = smoothstep(0.58, 0.66, cNoise * bandMask + bandMask * 0.25);

        vec3 cloudShaded = mix(uMidColor * 0.95 + vec3(0.08), uCloudColor, cloudHighlight);
        sky = mix(sky, cloudShaded, cloudShape * 0.78 * dayAmount);

        // Milky Way band: layered blue, violet, and teal procedural nebula clouds.
        float galaxyAxis = 0.39 + 0.13 * sin(az * 1.35 + 0.7) + 0.045 * cos(az * 3.4 - 0.2);
        float galaxyBand = 1.0 - smoothstep(0.09, 0.31, abs(h - galaxyAxis));
        float nebulaNoise = fbmCloud(vec2(az * 7.2 + uTime * 0.002, h * 18.0));
        float nebulaNoiseB = fbmCloud(vec2(az * 12.8 - uTime * 0.001, h * 31.0 + 3.7));
        float nebulaCloud = smoothstep(0.34, 0.68, nebulaNoise) * galaxyBand;
        float nebulaFilament = smoothstep(0.5, 0.78, nebulaNoiseB) * galaxyBand;
        vec3 nebulaBlue = vec3(0.055, 0.105, 0.34);
        vec3 nebulaViolet = vec3(0.3, 0.12, 0.56);
        vec3 nebulaTeal = vec3(0.08, 0.34, 0.53);
        vec3 nebulaColor = mix(nebulaBlue, nebulaViolet, smoothstep(0.38, 0.74, nebulaNoise));
        nebulaColor = mix(nebulaColor, nebulaTeal, smoothstep(0.66, 0.88, nebulaNoiseB) * 0.52);
        sky = mix(sky, nebulaColor, nebulaCloud * 0.78 * uNightAmount);
        sky += nebulaColor * nebulaFilament * 0.24 * uNightAmount;

        // Sparse star field with a gentle, non-synchronous twinkle.
        vec2 starGrid = vec2(az * 60.0, h * 48.0);
        vec2 starCell = floor(starGrid);
        vec2 starLocal = fract(starGrid);
        float starSeed = hash21(starCell + 13.7);
        vec2 starOffset = vec2(hash21(starCell + 4.2), hash21(starCell + 29.1)) * 0.72 + 0.14;
        float starDistance = length((starLocal - starOffset) * vec2(1.0, 0.9));
        float starShape = 1.0 - smoothstep(0.025, 0.16, starDistance);
        float starExists = step(0.94, starSeed);
        float twinkle = 0.76 + 0.24 * sin(uTime * (1.1 + starSeed * 2.8) + starSeed * 40.0);
        vec3 starTint = mix(vec3(0.58, 0.72, 1.0), vec3(1.0, 0.86, 0.68), hash21(starCell + 52.4));
        float largeStar = step(0.994, starSeed) * (1.0 - smoothstep(0.06, 0.24, starDistance));
        float visibleStars = (starShape + largeStar * 0.42) * starExists * twinkle * smoothstep(0.015, 0.12, h);
        sky += starTint * visibleStars * 1.45 * uNightAmount;

        // Three small constellations take turns drawing, glowing, and fading away.
        vec2 skyPoint = vec2(az, h);
        float cycle = mod(uTime, 18.0);
        float phaseA = cycle;
        float phaseB = cycle - 5.7;
        float phaseC = cycle - 11.4;
        float drawA = clamp(phaseA / 1.35, 0.0, 1.0);
        float drawB = clamp(phaseB / 1.35, 0.0, 1.0);
        float drawC = clamp(phaseC / 1.35, 0.0, 1.0);
        float alphaA = constellationEnvelope(phaseA);
        float alphaB = constellationEnvelope(phaseB);
        float alphaC = constellationEnvelope(phaseC);

        vec2 a0 = vec2(-2.68, 0.15);
        vec2 a1 = vec2(-2.43, 0.25);
        vec2 a2 = vec2(-2.17, 0.21);
        vec2 a3 = vec2(-1.98, 0.4);
        vec2 a4 = vec2(-1.72, 0.32);
        vec2 a5 = vec2(-1.53, 0.49);
        float linesA = 0.0;
        linesA = max(linesA, constellationStroke(skyPoint, a0, a1, drawA, 0.0, 5.0));
        linesA = max(linesA, constellationStroke(skyPoint, a1, a2, drawA, 1.0, 5.0));
        linesA = max(linesA, constellationStroke(skyPoint, a2, a3, drawA, 2.0, 5.0));
        linesA = max(linesA, constellationStroke(skyPoint, a3, a4, drawA, 3.0, 5.0));
        linesA = max(linesA, constellationStroke(skyPoint, a4, a5, drawA, 4.0, 5.0));
        float nodesA = max(max(max(constellationNodeReveal(skyPoint, a0, drawA, 0.0), constellationNodeReveal(skyPoint, a1, drawA, 0.2)), max(constellationNodeReveal(skyPoint, a2, drawA, 0.4), constellationNodeReveal(skyPoint, a3, drawA, 0.6))), max(constellationNodeReveal(skyPoint, a4, drawA, 0.8), constellationNodeReveal(skyPoint, a5, drawA, 1.0)));

        vec2 b0 = vec2(-0.62, 0.32);
        vec2 b1 = vec2(-0.38, 0.45);
        vec2 b2 = vec2(-0.12, 0.37);
        vec2 b3 = vec2(0.04, 0.57);
        vec2 b4 = vec2(0.31, 0.53);
        float linesB = 0.0;
        linesB = max(linesB, constellationStroke(skyPoint, b0, b1, drawB, 0.0, 4.0));
        linesB = max(linesB, constellationStroke(skyPoint, b1, b2, drawB, 1.0, 4.0));
        linesB = max(linesB, constellationStroke(skyPoint, b2, b3, drawB, 2.0, 4.0));
        linesB = max(linesB, constellationStroke(skyPoint, b3, b4, drawB, 3.0, 4.0));
        float nodesB = max(max(max(constellationNodeReveal(skyPoint, b0, drawB, 0.0), constellationNodeReveal(skyPoint, b1, drawB, 0.25)), max(constellationNodeReveal(skyPoint, b2, drawB, 0.5), constellationNodeReveal(skyPoint, b3, drawB, 0.75))), constellationNodeReveal(skyPoint, b4, drawB, 1.0));

        vec2 c0 = vec2(1.45, 0.19);
        vec2 c1 = vec2(1.7, 0.31);
        vec2 c2 = vec2(1.98, 0.25);
        vec2 c3 = vec2(2.17, 0.43);
        vec2 c4 = vec2(2.43, 0.5);
        float linesC = 0.0;
        linesC = max(linesC, constellationStroke(skyPoint, c0, c1, drawC, 0.0, 4.0));
        linesC = max(linesC, constellationStroke(skyPoint, c1, c2, drawC, 1.0, 4.0));
        linesC = max(linesC, constellationStroke(skyPoint, c2, c3, drawC, 2.0, 4.0));
        linesC = max(linesC, constellationStroke(skyPoint, c3, c4, drawC, 3.0, 4.0));
        float nodesC = max(max(max(constellationNodeReveal(skyPoint, c0, drawC, 0.0), constellationNodeReveal(skyPoint, c1, drawC, 0.25)), max(constellationNodeReveal(skyPoint, c2, drawC, 0.5), constellationNodeReveal(skyPoint, c3, drawC, 0.75))), constellationNodeReveal(skyPoint, c4, drawC, 1.0));
        float constellationPulse = 0.82 + 0.18 * sin(uTime * 5.2);
        sky += vec3(0.43, 0.78, 1.0) * (linesA * 0.92 + nodesA * 0.8) * alphaA * constellationPulse * uNightAmount;
        sky += vec3(0.72, 0.62, 1.0) * (linesB * 0.92 + nodesB * 0.8) * alphaB * constellationPulse * uNightAmount;
        sky += vec3(1.0, 0.78, 0.56) * (linesC * 0.92 + nodesC * 0.8) * alphaC * constellationPulse * uNightAmount;

        // A warm full moon with soft halo and subtle procedural lunar markings.
        float moonAngle = acos(clamp(dot(dir, normalize(uMoonDir)), -1.0, 1.0));
        float moonDisc = 1.0 - smoothstep(0.031, 0.036, moonAngle);
        float moonHalo = exp(-moonAngle * 34.0) * 0.18 + exp(-moonAngle * 11.0) * 0.08;
        float moonTexture = fbmCloud(vec2(dir.x * 54.0 + 3.2, dir.y * 56.0 - 7.1));
        float moonSea = smoothstep(0.43, 0.58, moonTexture) * 0.12;
        vec3 moonSurface = uMoonColor * (0.9 + moonTexture * 0.1) - vec3(moonSea * 0.26, moonSea * 0.2, moonSea * 0.08);
        sky = mix(sky, moonSurface, moonDisc * uNightAmount);
        sky += uMoonColor * moonHalo * uNightAmount;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  return { material, uniforms };
}
