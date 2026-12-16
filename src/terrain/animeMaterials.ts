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

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uTopColor, smoothstep(0.24, 0.88, h));

        // Soft warm anime sun halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunGlowColor * pow(sunDot, 10.0) * 0.32;
        sky += uSunGlowColor * smoothstep(0.996, 0.9995, sunDot) * 0.55;

        // Stylized cel-stepped cumulus clouds near the horizon/mid-sky
        float az = atan(dir.z, dir.x);
        vec2 cloudUv = vec2(az * 2.6 + uTime * 0.012, h * 7.5);
        float cNoise = fbmCloud(cloudUv);
        float bandMask = smoothstep(0.04, 0.15, h) * (1.0 - smoothstep(0.28, 0.55, h));
        float cloudShape = smoothstep(0.52, 0.58, cNoise * bandMask + bandMask * 0.25);
        float cloudHighlight = smoothstep(0.58, 0.66, cNoise * bandMask + bandMask * 0.25);

        vec3 cloudShaded = mix(uMidColor * 0.95 + vec3(0.08), uCloudColor, cloudHighlight);
        sky = mix(sky, cloudShaded, cloudShape * 0.78);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  return { material, uniforms };
}
