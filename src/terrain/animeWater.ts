import * as THREE from 'three';
import { SkyDomeUniforms } from './animeMaterials';
import {
  LAKE,
  MAP_RADIUS,
  RIVER_DEPTH,
  RIVER_END_Z,
  RIVER_HALF_WIDTH,
  RIVER_START_Z,
  groundHeightAt,
  riverCenterX,
  riverSurfaceHeightAt,
} from './heightfield';

export interface AnimeWaterSystem {
  update: (dt: number) => void;
  splash: (x: number, z: number, strength?: number) => void;
  dispose: () => void;
}

interface RibbonPoint {
  x: number;
  y: number;
  z: number;
}

const WATER_VERTEX_SHADER = `
  attribute float aWaterDepth;
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vWaterDepth;

  float waterWave(vec3 p) {
    return sin(p.x * 0.78 + p.z * 0.36 + uTime * 1.18) * 0.055
      + sin(p.z * 1.53 - p.x * 0.29 + uTime * 1.62) * 0.022;
  }

  void main() {
    vec3 displaced = position;
    displaced.y += waterWave(position);
    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    vWaterDepth = aWaterDepth;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const WATER_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDir;
  uniform vec3 uMoonColor;
  uniform float uNightAmount;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vWaterDepth;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float waveA = sin(vWorldPosition.x * 0.72 + vWorldPosition.z * 0.43 + uTime * 1.2);
    float waveB = sin(vWorldPosition.z * 1.55 - vWorldPosition.x * 0.32 + uTime * 1.6);
    vec3 normal = normalize(vWorldNormal + vec3(waveA * 0.105, 0.0, waveB * 0.105));
    vec3 reflectedSkyDir = reflect(-viewDir, normal);

    float depth = clamp(vWaterDepth, 0.0, 1.0);
    float broadWave = smoothstep(-0.1, 0.85, waveA * 0.55 + waveB * 0.38);
    float fineWave = smoothstep(0.86, 0.98, sin(vWorldPosition.x * 1.8 + vWorldPosition.z * 2.25 + uTime * 1.8));
    vec3 shallowWater = vec3(0.2, 0.72, 0.86);
    vec3 deepWater = vec3(0.035, 0.23, 0.46);
    vec3 waterColor = mix(shallowWater, deepWater, pow(depth, 0.82));
    waterColor *= 0.99 + broadWave * 0.018;

    float skyReflectionBand = smoothstep(-0.08, 0.72, reflectedSkyDir.y);
    vec3 reflectedSky = mix(uSkyHorizon, uSkyTop, skyReflectionBand);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.6);
    waterColor = mix(waterColor, reflectedSky * vec3(0.4, 0.62, 0.82), 0.035 + fresnel * 0.13);

    vec3 sunReflection = reflect(-normalize(uSunDir), normal);
    float sunGlint = pow(max(dot(sunReflection, viewDir), 0.0), 72.0) * (1.0 - uNightAmount);
    vec3 moonReflection = reflect(-normalize(uMoonDir), normal);
    float moonGlint = pow(max(dot(moonReflection, viewDir), 0.0), 82.0) * uNightAmount;
    float flowStreak = sin(vWorldPosition.z * 1.75 + sin(vWorldPosition.x * 0.82) + uTime * 1.1);
    float brokenStroke = smoothstep(-0.15, 0.34, sin(vWorldPosition.x * 2.6 + vWorldPosition.z * 0.92 + uTime * 0.3));
    float brushStroke = smoothstep(0.948, 0.994, flowStreak) * brokenStroke;
    float glimmer = clamp(fineWave * 0.11 + brushStroke * 0.22, 0.0, 0.18);
    waterColor += vec3(0.2, 0.4, 0.53) * glimmer;
    waterColor += uSunColor * sunGlint * 0.32;
    waterColor += uMoonColor * moonGlint * 0.26;

    waterColor = mix(waterColor, waterColor * vec3(0.68, 0.84, 1.1), uNightAmount * 0.32);
    gl_FragColor = vec4(waterColor, 0.70 + depth * 0.25);
  }
`;

const FOAM_FRAGMENT_SHADER = `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  void main() {
    float shimmer = 0.72 + 0.2 * sin(vWorldPosition.x * 2.4 + vWorldPosition.z * 1.8 + uTime * 2.1);
    float flecks = smoothstep(0.58, 0.94, sin(vWorldPosition.z * 5.0 - uTime * 2.0 + sin(vWorldPosition.x * 3.0)));
    gl_FragColor = vec4(vec3(0.67, 0.98, 0.94), shimmer * (0.68 + flecks * 0.22));
  }
`;

function pushFoamRibbon(
  points: RibbonPoint[],
  baseWidth: number,
  positions: number[],
  indices: number[],
): void {
  if (points.length < 2) return;
  const start = positions.length / 3;

  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    const invLength = 1 / (Math.hypot(dx, dz) || 1);
    const px = -dz * invLength;
    const pz = dx * invLength;
    const taper = Math.sin((index / (points.length - 1)) * Math.PI) * 0.56 + 0.44;
    const wobble = 0.84 + 0.16 * Math.sin(index * 2.17 + point.x * 1.9);
    const halfWidth = baseWidth * taper * wobble;
    positions.push(
      point.x + px * halfWidth,
      point.y,
      point.z + pz * halfWidth,
      point.x - px * halfWidth,
      point.y,
      point.z - pz * halfWidth,
    );
    if (index > 0) {
      const a = start + (index - 1) * 2;
      const b = a + 1;
      const c = start + index * 2;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  });
}

function createShoreFoamGeometry(seed: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const phase = (seed % 997) * 0.017;

  // Broken hand-painted foam strokes around the lake shore.
  const lakeChunks = 42;
  for (let chunk = 0; chunk < lakeChunks; chunk++) {
    if ((chunk + seed) % 4 === 0) continue;
    const start = (chunk / lakeChunks) * Math.PI * 2 + phase * 0.01;
    const length = (Math.PI * 2 / lakeChunks) * (0.52 + 0.24 * Math.sin(chunk * 1.73));
    const points: RibbonPoint[] = [];
    for (let step = 0; step <= 4; step++) {
      const angle = start + (step / 4) * length;
      const irregular = 1 + 0.012 * Math.sin(angle * 13 + phase);
      points.push({
        x: LAKE.centerX + Math.cos(angle) * LAKE.radiusX * LAKE.waterlineScale * irregular,
        y: LAKE.surfaceY + 0.035,
        z: LAKE.centerZ + Math.sin(angle) * LAKE.radiusZ * LAKE.waterlineScale * irregular,
      });
    }
    pushFoamRibbon(points, 0.072, positions, indices);
  }

  // Alternating foam curls follow the two river banks as the channel winds downhill.
  const stepZ = 2.0;
  for (let z = RIVER_START_Z + 1; z < RIVER_END_Z - 0.4; z += stepZ) {
    for (const side of [-1, 1]) {
      const sideIndex = Math.round(z / stepZ) + (side > 0 ? 1 : 0);
      if (sideIndex % 3 === 0) continue;
      const strokeLength = 0.68 + 0.24 * Math.sin(z * 1.7 + side);
      const points: RibbonPoint[] = [];
      for (let step = 0; step <= 4; step++) {
        const sampleZ = z + (step / 4) * strokeLength;
        const bankOffset = side * (RIVER_HALF_WIDTH - 0.045 + 0.025 * Math.sin(sampleZ * 2.8));
        points.push({
          x: riverCenterX(sampleZ) + bankOffset,
          y: riverSurfaceHeightAt(sampleZ) + 0.035,
          z: sampleZ,
        });
      }
      pushFoamRibbon(points, 0.06, positions, indices);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'aWaterDepth',
    new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3), 1),
  );
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

interface SplashRing {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  elapsed: number;
  duration: number;
  endScale: number;
  delay: number;
}

interface SplashDrop {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  velocity: THREE.Vector3;
  elapsed: number;
  duration: number;
  baseScale: number;
}

export function createAnimeWaterSystem(
  worldGroup: THREE.Group,
  skyUniforms: SkyDomeUniforms,
  seed: number,
): AnimeWaterSystem {
  let disposed = false;
  let time = 0;
  const systemGroup = new THREE.Group();
  systemGroup.name = 'Hand-painted lake and winding stream';

  const uniforms = {
    uTime: { value: 0 },
    uSkyTop: skyUniforms.uTopColor,
    uSkyHorizon: skyUniforms.uHorizonColor,
    uSunDir: skyUniforms.uSunDir,
    uSunColor: skyUniforms.uSunGlowColor,
    uMoonDir: skyUniforms.uMoonDir,
    uMoonColor: skyUniforms.uMoonColor,
    uNightAmount: skyUniforms.uNightAmount,
  };
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const foamUniforms = { uTime: { value: 0 } };
  const foamMaterial = new THREE.ShaderMaterial({
    uniforms: foamUniforms,
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: FOAM_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const riverSegments = 420;
  const riverWidthSegments = 12;
  const lakeGeo = createLakeGeometry(seed);
  const lakeBedGeo = createLakeBedGeometry(seed);
  const riverBedGeo = createRiverBedGeometry(seed, riverSegments, riverWidthSegments);
  const lakeShoreGeo = createLakeShoreGeometry(seed);
  const bedMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  const shoreMaterial = new THREE.MeshToonMaterial({ vertexColors: true });
  const lakeBedMesh = new THREE.Mesh(lakeBedGeo, bedMaterial);
  lakeBedMesh.name = 'Shallow sand and deep blue lake bed';
  lakeBedMesh.renderOrder = 1;
  systemGroup.add(lakeBedMesh);
  const riverBedMesh = new THREE.Mesh(riverBedGeo, bedMaterial);
  riverBedMesh.name = 'Submerged stones along stream bed';
  riverBedMesh.renderOrder = 1;
  systemGroup.add(riverBedMesh);
  const lakeShoreMesh = new THREE.Mesh(lakeShoreGeo, shoreMaterial);
  lakeShoreMesh.name = 'Raised sandy rim around the lake';
  lakeShoreMesh.renderOrder = 1;
  systemGroup.add(lakeShoreMesh);
  const lakeMesh = new THREE.Mesh(lakeGeo, waterMaterial);
  lakeMesh.name = 'Celadon moon lake';
  lakeMesh.renderOrder = 2;
  systemGroup.add(lakeMesh);

  const riverPositions: number[] = [];
  const riverUvs: number[] = [];
  const riverDepths: number[] = [];
  const riverIndices: number[] = [];
  for (let i = 0; i <= riverSegments; i++) {
    const t = i / riverSegments;
    const z = RIVER_START_Z + t * (RIVER_END_Z - RIVER_START_Z + 2.2);
    const x = riverCenterX(z);
    const y = riverSurfaceHeightAt(z);
    for (let j = 0; j <= riverWidthSegments; j++) {
      const across = j / riverWidthSegments;
      const lateral = across * 2 - 1;
      riverPositions.push(x + lateral * RIVER_HALF_WIDTH, y, z);
      riverUvs.push(across, z * 0.17);
      riverDepths.push(Math.pow(1 - Math.abs(lateral), 0.7));
      if (i < riverSegments && j < riverWidthSegments) {
        const a = i * (riverWidthSegments + 1) + j;
        const b = a + riverWidthSegments + 1;
        riverIndices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const riverGeo = new THREE.BufferGeometry();
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(riverPositions, 3));
  riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(riverUvs, 2));
  riverGeo.setAttribute('aWaterDepth', new THREE.Float32BufferAttribute(riverDepths, 1));
  riverGeo.setIndex(riverIndices);
  riverGeo.computeVertexNormals();
  riverGeo.computeBoundingSphere();
  const riverMesh = new THREE.Mesh(riverGeo, waterMaterial);
  riverMesh.name = 'Narrow winding stream';
  riverMesh.renderOrder = 2;
  systemGroup.add(riverMesh);

  const foamGeo = createShoreFoamGeometry(seed);
  const foamMesh = new THREE.Mesh(foamGeo, foamMaterial);
  foamMesh.name = 'Foam along soil and water';
  foamMesh.renderOrder = 3;
  systemGroup.add(foamMesh);

  const ringGeo = new THREE.RingGeometry(0.28, 0.36, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const dropGeo = new THREE.SphereGeometry(1, 8, 6);
  const dropMaterial = new THREE.MeshBasicMaterial({
    color: '#c9fff8',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rings: SplashRing[] = [];
  const drops: SplashDrop[] = [];

  worldGroup.add(systemGroup);

  const splash = (x: number, z: number, strength = 1) => {
    if (disposed) return;
    const surfaceY =
      Math.hypot((x - LAKE.centerX) / LAKE.radiusX, (z - LAKE.centerZ) / LAKE.radiusZ) <= 1
        ? LAKE.surfaceY
        : riverSurfaceHeightAt(z);
    const ringCount = strength > 1.2 ? 3 : 2;
    for (let i = 0; i < ringCount; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: i === 0 ? '#e0fff8' : '#82e9e5',
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, material);
      mesh.rotation.y = (seed % 11) * 0.13;
      mesh.position.set(x, surfaceY + 0.055 + i * 0.006, z);
      mesh.scale.setScalar(0.12 + i * 0.045);
      mesh.renderOrder = 4;
      systemGroup.add(mesh);
      rings.push({
        mesh,
        elapsed: 0,
        duration: 0.54 + i * 0.12,
        endScale: (1.15 + i * 0.48) * strength,
        delay: i * 0.1,
      });
    }

    const dropletCount = Math.round(12 + strength * 8);
    for (let i = 0; i < dropletCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (1.25 + Math.random() * 2.2) * strength;
      const mesh = new THREE.Mesh(dropGeo, dropMaterial);
      const scale = 0.035 + Math.random() * 0.035;
      mesh.scale.setScalar(scale);
      mesh.position.set(x, surfaceY + 0.08, z);
      mesh.renderOrder = 5;
      systemGroup.add(mesh);
      drops.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          (2.0 + Math.random() * 2.2) * strength,
          Math.sin(angle) * speed,
        ),
        elapsed: 0,
        duration: 0.42 + Math.random() * 0.3,
        baseScale: scale,
      });
    }
  };

  const update = (dt: number) => {
    if (disposed) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    time += safeDt;
    uniforms.uTime.value = time;
    foamUniforms.uTime.value = time;

    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.elapsed += safeDt;
      if (ring.elapsed < ring.delay) continue;
      const t = THREE.MathUtils.clamp(
        (ring.elapsed - ring.delay) / ring.duration,
        0,
        1,
      );
      const smooth = t * (2 - t);
      ring.mesh.scale.setScalar(0.12 + (ring.endScale - 0.12) * smooth);
      ring.mesh.material.opacity = (1 - t) * 0.86;
      if (t >= 1) {
        systemGroup.remove(ring.mesh);
        ring.mesh.material.dispose();
        rings.splice(i, 1);
      }
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      drop.elapsed += safeDt;
      drop.velocity.y -= 8.2 * safeDt;
      drop.mesh.position.addScaledVector(drop.velocity, safeDt);
      drop.mesh.scale.setScalar(drop.baseScale * (1 - drop.elapsed / drop.duration));
      if (drop.elapsed >= drop.duration) {
        systemGroup.remove(drop.mesh);
        drops.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const ring of rings) ring.mesh.material.dispose();
    rings.length = 0;
    drops.length = 0;
    systemGroup.removeFromParent();
    lakeGeo.dispose();
    lakeBedGeo.dispose();
    riverBedGeo.dispose();
    lakeShoreGeo.dispose();
    bedMaterial.dispose();
    shoreMaterial.dispose();
    riverGeo.dispose();
    foamGeo.dispose();
    ringGeo.dispose();
    dropGeo.dispose();
    dropMaterial.dispose();
    waterMaterial.dispose();
    foamMaterial.dispose();
  };

  return { update, splash, dispose };
}

function createLakeGeometry(seed: number): THREE.BufferGeometry {
  const radialRings = 24;
  const radialSegments = 144;
  const positions: number[] = [LAKE.centerX, LAKE.surfaceY, LAKE.centerZ];
  const uvs: number[] = [0.5, 0.5];
  const depths: number[] = [1];
  const indices: number[] = [];

  for (let ring = 1; ring <= radialRings; ring++) {
    const radius = ring / radialRings;
    for (let segment = 0; segment < radialSegments; segment++) {
      const angle = (segment / radialSegments) * Math.PI * 2;
      const dx = Math.cos(angle) * radius;
      const dz = -Math.sin(angle) * radius;
      positions.push(
        LAKE.centerX + dx * LAKE.radiusX,
        LAKE.surfaceY,
        LAKE.centerZ + dz * LAKE.radiusZ,
      );
      uvs.push(dx * 0.5 + 0.5, dz * 0.5 + 0.5);
      const lakeFloor = groundHeightAt(
        LAKE.centerX + dx * LAKE.radiusX,
        LAKE.centerZ + dz * LAKE.radiusZ,
        seed,
      );
      depths.push(THREE.MathUtils.clamp((LAKE.surfaceY - lakeFloor) / LAKE.depth, 0, 1));
    }
  }

  const firstRing = 1;
  for (let segment = 0; segment < radialSegments; segment++) {
    const next = (segment + 1) % radialSegments;
    indices.push(0, firstRing + segment, firstRing + next);
  }

  for (let ring = 1; ring < radialRings; ring++) {
    const innerStart = 1 + (ring - 1) * radialSegments;
    const outerStart = 1 + ring * radialSegments;
    for (let segment = 0; segment < radialSegments; segment++) {
      const next = (segment + 1) % radialSegments;
      const inner = innerStart + segment;
      const innerNext = innerStart + next;
      const outer = outerStart + segment;
      const outerNext = outerStart + next;
      indices.push(inner, outer, innerNext, innerNext, outer, outerNext);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aWaterDepth', new THREE.Float32BufferAttribute(depths, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function createLakeBedGeometry(seed: number): THREE.BufferGeometry {
  const radialRings = 24;
  const radialSegments = 144;
  const bedRadius = LAKE.waterlineScale;
  const centerFloor = groundHeightAt(LAKE.centerX, LAKE.centerZ, seed);
  const centerDepth = THREE.MathUtils.clamp((LAKE.surfaceY - centerFloor) / LAKE.depth, 0, 1);
  const positions: number[] = [
    LAKE.centerX,
    terrainMeshHeightAt(LAKE.centerX, LAKE.centerZ, seed) + 0.035 * Math.min(1, centerDepth / 0.22),
    LAKE.centerZ,
  ];
  const colors: number[] = [];
  const indices: number[] = [];
  const shoreColor = new THREE.Color('#cbb782');
  const deepColor = new THREE.Color('#376a87');
  const color = new THREE.Color();

  color.copy(deepColor);
  colors.push(color.r, color.g, color.b);

  for (let ring = 1; ring <= radialRings; ring++) {
    const radius = (ring / radialRings) * bedRadius;
    for (let segment = 0; segment < radialSegments; segment++) {
      const angle = (segment / radialSegments) * Math.PI * 2;
      const x = LAKE.centerX + Math.cos(angle) * radius * LAKE.radiusX;
      const z = LAKE.centerZ - Math.sin(angle) * radius * LAKE.radiusZ;
      const terrainY = terrainMeshHeightAt(x, z, seed);
      const depth = THREE.MathUtils.clamp((LAKE.surfaceY - terrainY) / LAKE.depth, 0, 1);
      positions.push(x, terrainY + 0.035 * Math.min(1, depth / 0.22), z);
      const radialDepth = 1 - THREE.MathUtils.smoothstep(radius / bedRadius, 0.28, 1.0);
      color.copy(shoreColor).lerp(deepColor, Math.pow(radialDepth, 0.8));
      colors.push(color.r, color.g, color.b);
    }
  }

  for (let segment = 0; segment < radialSegments; segment++) {
    const next = (segment + 1) % radialSegments;
    indices.push(0, 1 + segment, 1 + next);
  }
  for (let ring = 1; ring < radialRings; ring++) {
    const innerStart = 1 + (ring - 1) * radialSegments;
    const outerStart = 1 + ring * radialSegments;
    for (let segment = 0; segment < radialSegments; segment++) {
      const next = (segment + 1) % radialSegments;
      const inner = innerStart + segment;
      const innerNext = innerStart + next;
      const outer = outerStart + segment;
      const outerNext = outerStart + next;
      indices.push(inner, outer, innerNext, innerNext, outer, outerNext);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function createLakeShoreGeometry(seed: number): THREE.BufferGeometry {
  const radialRings = 20;
  const radialSegments = 144;
  const innerRadius = LAKE.waterlineScale;
  const outerRadius = 1.2;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const sandColor = new THREE.Color('#ddc795');
  const grassColor = new THREE.Color('#82b98a');
  const color = new THREE.Color();

  for (let ring = 0; ring <= radialRings; ring++) {
    const t = ring / radialRings;
    const radius = THREE.MathUtils.lerp(innerRadius, outerRadius, t);
    for (let segment = 0; segment < radialSegments; segment++) {
      const angle = (segment / radialSegments) * Math.PI * 2;
      const x = LAKE.centerX + Math.cos(angle) * radius * LAKE.radiusX;
      const z = LAKE.centerZ - Math.sin(angle) * radius * LAKE.radiusZ;
      const terrainY = terrainMeshHeightAt(x, z, seed);
      positions.push(x, terrainY + 0.035, z);
      const grassBlend = THREE.MathUtils.smoothstep(radius, 1.02, outerRadius);
      const brushVariation = 0.96 + 0.04 * Math.sin(angle * 19 + radius * 28);
      color.copy(sandColor).lerp(grassColor, grassBlend).multiplyScalar(brushVariation);
      colors.push(color.r, color.g, color.b);
      if (ring < radialRings) {
        const a = ring * radialSegments + segment;
        const nextSegment = ring * radialSegments + (segment + 1) % radialSegments;
        const outerA = (ring + 1) * radialSegments + segment;
        const outerNext = (ring + 1) * radialSegments + (segment + 1) % radialSegments;
        indices.push(a, outerA, nextSegment, nextSegment, outerA, outerNext);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function createRiverBedGeometry(
  seed: number,
  riverSegments: number,
  widthSegments: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stoneColor = new THREE.Color('#7c9fa2');
  const deepColor = new THREE.Color('#294a67');
  const color = new THREE.Color();

  for (let i = 0; i <= riverSegments; i++) {
    const t = i / riverSegments;
    const z = RIVER_START_Z + t * (RIVER_END_Z - RIVER_START_Z + 2.2);
    const centerX = riverCenterX(z);
    for (let j = 0; j <= widthSegments; j++) {
      const lateral = (j / widthSegments) * 2 - 1;
      const x = centerX + lateral * RIVER_HALF_WIDTH;
      const terrainY = terrainMeshHeightAt(x, z, seed);
      const depth = THREE.MathUtils.clamp((riverSurfaceHeightAt(z) - terrainY) / RIVER_DEPTH, 0, 1);
      positions.push(x, terrainY + 0.035 * Math.min(1, depth / 0.22), z);
      color.copy(stoneColor).lerp(deepColor, Math.pow(depth, 0.76));
      colors.push(color.r, color.g, color.b);
      if (i < riverSegments && j < widthSegments) {
        const a = i * (widthSegments + 1) + j;
        const b = a + widthSegments + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function terrainMeshHeightAt(x: number, z: number, seed: number): number {
  const segments = 188;
  const size = MAP_RADIUS * 2;
  const step = size / segments;
  const gridX = THREE.MathUtils.clamp((x + MAP_RADIUS) / step, 0, segments);
  const gridZ = THREE.MathUtils.clamp((z + MAP_RADIUS) / step, 0, segments);
  const cellX = Math.min(segments - 1, Math.floor(gridX));
  const cellZ = Math.min(segments - 1, Math.floor(gridZ));
  const fx = gridX - cellX;
  const fz = gridZ - cellZ;
  const x0 = -MAP_RADIUS + cellX * step;
  const z0 = -MAP_RADIUS + cellZ * step;
  const vertexHeight = (vertexX: number, vertexZ: number) => {
    const distance = Math.hypot(vertexX, vertexZ);
    const outerDrop = distance > 52 ? Math.min(2.6, (distance - 52) * 0.12) : 0;
    return groundHeightAt(vertexX, vertexZ, seed) - outerDrop;
  };
  const h00 = vertexHeight(x0, z0);
  const h10 = vertexHeight(x0 + step, z0);
  const h01 = vertexHeight(x0, z0 + step);

  if (fx + fz <= 1) {
    return h00 * (1 - fx - fz) + h10 * fx + h01 * fz;
  }

  const h11 = vertexHeight(x0 + step, z0 + step);
  return h01 * (1 - fx) + h10 * (1 - fz) + h11 * (fx + fz - 1);
}
