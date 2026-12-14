import * as THREE from "three";
import type { DungeonDecal, DungeonEmitter, DungeonEnvironmentSettings, Vec3 } from "./dungeonEditorData";

/**
 * Phase 10 · Dungeon 9 corruption effects, driven by the editor data (dungeon.json) — the game, Test Play and the
 * editor viewport use this one module:
 *
 * - texture sky: a panorama on the camera-following sky dome. The supplied Dungeon 9 image is NOT a true
 *   equirectangular (its horizon sits at ~86 % of the height, the top row is the zenith), so the shader maps a view
 *   direction to the image by azimuth (u, with yaw / mirror) and elevation (90° → v 0, 0° → `horizonV`, −15° → v 1).
 *   No mipmaps (no seam line where atan wraps), depthWrite off, renderOrder −10: it never hides objects or fog.
 * - decals: a lightweight projection — a quad on the surface point recorded by the editor, re-snapped to the
 *   object's real surface by one short ray along its normal (a replaced model is re-projected; when no surface is
 *   found the decal is hidden and reported in `warnings`). Transparent, depthWrite off, polygonOffset (no
 *   z-fighting), front side only (never seen from behind a wall), optional faint purple emissive (no bloom).
 * - FireSmokeSystem: self-made fire / black smoke billboards (CanvasTexture sprites, one instanced quad mesh per
 *   kind, additive fire / normal-blended smoke, fogged), one shared particle pool with a hard cap, spawning only
 *   from emitters near the camera, delta-time integrated, no lights, no shadows. dispose() frees everything.
 */

/* ------------------------------------------------------------------ texture sky */
const TEXTURE_SKY_FRAGMENT = `uniform sampler2D map;
uniform float horizonV;
uniform float yaw;
uniform float mirror;
uniform float brightness;
varying vec3 vDir;
const float PI = 3.141592653589793;
void main(){
  vec3 d = normalize(vDir);
  float u = 0.5 + atan(d.x, -d.z) / (2.0 * PI) + yaw;
  u = fract(u);
  if (mirror > 0.5) u = 1.0 - u;
  float e = asin(clamp(d.y, -1.0, 1.0)) * 180.0 / PI;
  float v = e >= 0.0 ? horizonV * (1.0 - e / 90.0) : horizonV + (1.0 - horizonV) * min(1.0, -e / 15.0);
  vec3 col = texture2D(map, vec2(u, 1.0 - clamp(v, 0.002, 0.998))).rgb * brightness;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const skyTextures = new Map<string, THREE.Texture>();
function loadSkyTexture(url: string): THREE.Texture {
  let texture = skyTextures.get(url);
  if (!texture) {
    texture = new THREE.TextureLoader().load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    skyTextures.set(url, texture);
  }
  return texture;
}

/** Swaps the sky dome's material for the panorama (and back when the sky is not "texture"). */
export function applyTextureSky(skyMesh: THREE.Mesh, settings: DungeonEnvironmentSettings, urlOf: (path: string) => string): boolean {
  let material = skyMesh.userData.textureSkyMaterial as THREE.ShaderMaterial | undefined;
  if (settings.sky !== "texture" || !settings.skyTexture) return false;
  if (!material) {
    material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      uniforms: { map: { value: null }, horizonV: { value: 0.86 }, yaw: { value: 0 }, mirror: { value: 0 }, brightness: { value: 1 } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: TEXTURE_SKY_FRAGMENT,
    });
    material.userData.noToon = true;
    skyMesh.userData.textureSkyMaterial = material;
    if (!skyMesh.userData.originalMaterial) skyMesh.userData.originalMaterial = skyMesh.material;
  }
  material.uniforms.map.value = loadSkyTexture(urlOf(settings.skyTexture));
  material.uniforms.horizonV.value = settings.skyHorizonV ?? 0.86;
  material.uniforms.yaw.value = (settings.skyYaw ?? 0) / 360;
  material.uniforms.mirror.value = settings.skyMirror ? 1 : 0;
  material.uniforms.brightness.value = settings.skyBrightness ?? 1;
  skyMesh.material = material;
  return true;
}

/* ------------------------------------------------------------------ decals */
const decalTextures = new Map<string, THREE.Texture>();
function loadDecalTexture(url: string): THREE.Texture {
  let texture = decalTextures.get(url);
  if (!texture) {
    texture = new THREE.TextureLoader().load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    decalTextures.set(url, texture);
  }
  return texture;
}
const DECAL_GEOMETRY = new THREE.PlaneGeometry(1, 1);
const DECAL_GLOW = new THREE.Color("#8a3cff");

export type DecalAnchor = {
  /** the frame group (placement origin) the decal is added to */
  frame: THREE.Group;
  /** the object holder inside it (the object's local frame) */
  holder: THREE.Object3D;
};
export type CreatedDecal = { mesh: THREE.Mesh; snapped: boolean };

const ray = new THREE.Raycaster();
/**
 * One decal on one placement of its object. `position` / `normal` are holder-local; the mesh is a child of the frame
 * (so it moves with the placement) and is oriented by the holder's local transform. Returns null when no texture.
 */
export function createDecalMesh(decal: DungeonDecal, anchor: DecalAnchor, urlOf: (path: string) => string, materials: Map<string, THREE.Material>): CreatedDecal {
  const { holder, frame } = anchor;
  holder.updateMatrix();
  frame.updateMatrixWorld(true);
  const local = new THREE.Vector3(...decal.position).applyMatrix4(holder.matrix); // frame-local
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(holder.matrix);
  const normal = new THREE.Vector3(...decal.normal).applyMatrix3(normalMatrix).normalize();
  if (normal.lengthSq() < 0.5) normal.set(0, 1, 0);
  // re-snap to the real surface (handles replaced models): a short ray from outside along −normal
  let snapped = false;
  const worldPoint = local.clone().applyMatrix4(frame.matrixWorld);
  const worldNormal = normal.clone().transformDirection(frame.matrixWorld);
  const targets: THREE.Object3D[] = [];
  holder.traverse((node) => { if ((node as THREE.Mesh).isMesh && !node.userData.decal && !node.userData.colliderHelper) targets.push(node); });
  if (targets.length) {
    ray.set(worldPoint.clone().addScaledVector(worldNormal, 0.6), worldNormal.clone().negate());
    ray.far = 1.4;
    const hit = ray.intersectObjects(targets, false)[0];
    if (hit) {
      snapped = true;
      local.copy(frame.worldToLocal(hit.point.clone()));
      if (hit.face) {
        const faceNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        if (faceNormal.dot(worldNormal) > 0.6) normal.copy(faceNormal.transformDirection(new THREE.Matrix4().copy(frame.matrixWorld).invert()).normalize());
      }
    }
  }
  const key = `${decal.texture}|${decal.opacity}|${decal.glow ?? 0}`;
  let material = materials.get(key);
  if (!material) {
    const texture = loadDecalTexture(urlOf(decal.texture));
    material = new THREE.MeshLambertMaterial({
      map: texture, transparent: true, opacity: decal.opacity, depthWrite: false, side: THREE.FrontSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, alphaTest: 0.02,
      emissive: decal.glow ? DECAL_GLOW : new THREE.Color(0x000000), emissiveIntensity: (decal.glow ?? 0) * 0.35,
      ...(decal.glow ? { emissiveMap: texture } : {}),
    });
    material.userData.noToon = true;
    materials.set(key, material);
  }
  const mesh = new THREE.Mesh(DECAL_GEOMETRY, material);
  mesh.position.copy(local).addScaledVector(normal, 0.015);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  mesh.rotateZ(THREE.MathUtils.degToRad(decal.rotation));
  mesh.scale.set(decal.size[0], decal.size[1], 1);
  mesh.renderOrder = 2;
  mesh.userData.decal = decal.id;
  mesh.userData.decalSnapped = snapped || targets.length === 0;
  frame.add(mesh);
  return { mesh, snapped };
}

/** Frame-local position of an emitter / decal anchor point (holder-local → frame). */
export function anchorPoint(holder: THREE.Object3D, position: Vec3): THREE.Vector3 {
  holder.updateMatrix();
  return new THREE.Vector3(...position).applyMatrix4(holder.matrix);
}

/* ------------------------------------------------------------------ fire / smoke */
function makeFireTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 38, 2, 32, 34, 30);
  g.addColorStop(0, "rgba(255,248,210,1)");
  g.addColorStop(0.25, "rgba(255,196,90,0.95)");
  g.addColorStop(0.55, "rgba(240,92,28,0.6)");
  g.addColorStop(1, "rgba(120,20,8,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  // flame tongue: narrower at the top
  ctx.moveTo(32, 2);
  ctx.bezierCurveTo(48, 22, 60, 40, 50, 56);
  ctx.quadraticCurveTo(32, 66, 14, 56);
  ctx.bezierCurveTo(4, 40, 16, 22, 32, 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function makeSmokeTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  // a soft lumpy puff: a few overlapping radial blobs (deterministic)
  const blobs = [[32, 34, 24], [22, 30, 14], [42, 28, 15], [30, 22, 13], [38, 42, 13]];
  for (const [x, y, r] of blobs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const PARTICLE_VERTEX = `attribute vec3 offset;
attribute vec2 sizeAlpha;
attribute float spin;
varying vec2 vUv;
varying float vAlpha;
#include <fog_pars_vertex>
void main(){
  vUv = uv;
  vAlpha = sizeAlpha.y;
  vec4 mvPosition = modelViewMatrix * vec4(offset, 1.0);
  float c = cos(spin), s = sin(spin);
  vec2 p = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * sizeAlpha.x;
  mvPosition.xy += p;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PARTICLE_FRAGMENT = `uniform sampler2D map;
uniform vec3 tint;
varying vec2 vUv;
varying float vAlpha;
#include <fog_pars_fragment>
void main(){
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(t.rgb * tint, t.a * vAlpha);
  if (gl_FragColor.a < 0.004) discard;
  #include <fog_fragment>
}`;

type Particle = { alive: boolean; kind: 0 | 1; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; spin: number; spinV: number };
export type WorldEmitter = { emitter: DungeonEmitter; position: THREE.Vector3; fireCarry: number; smokeCarry: number };

/** Phase 10 hotfix (stutter): fewer particles, nearer spawning, and no quads right in front of the camera (fill rate). */
export const FIRE_SMOKE_LIMITS = { maxParticles: 600, spawnDistance: 62, drawDistance: 100, nearFade: 4 } as const;

/** Shared particle pool for every emitter of one dungeon visual. Add `object` to the scene; call update() per frame. */
export class FireSmokeSystem {
  readonly object = new THREE.Group();
  private readonly pool: Particle[] = [];
  private readonly meshes: [THREE.Mesh, THREE.Mesh];
  private readonly attributes: { offset: THREE.InstancedBufferAttribute; sizeAlpha: THREE.InstancedBufferAttribute; spin: THREE.InstancedBufferAttribute }[];
  private readonly geometries: THREE.InstancedBufferGeometry[] = [];
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly textures: THREE.Texture[];
  emitters: WorldEmitter[] = [];
  private seed = 1;
  private hint = 0;
  private last = -1;

  constructor() {
    this.object.name = "fire-smoke";
    this.textures = [makeFireTexture(), makeSmokeTexture()];
    for (let i = 0; i < FIRE_SMOKE_LIMITS.maxParticles; i += 1) this.pool.push({ alive: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 1, grow: 0, spin: 0, spinV: 0 });
    const quad = new THREE.PlaneGeometry(1, 1);
    this.attributes = [];
    const made = ([0, 1] as const).map((kind) => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = quad.index;
      geometry.setAttribute("position", quad.getAttribute("position"));
      geometry.setAttribute("uv", quad.getAttribute("uv"));
      const n = FIRE_SMOKE_LIMITS.maxParticles;
      const attrs = {
        offset: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage),
        sizeAlpha: new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage),
        spin: new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage),
      };
      geometry.setAttribute("offset", attrs.offset);
      geometry.setAttribute("sizeAlpha", attrs.sizeAlpha);
      geometry.setAttribute("spin", attrs.spin);
      geometry.instanceCount = 0;
      this.attributes.push(attrs);
      this.geometries.push(geometry);
      const material = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, tint: { value: kind === 0 ? new THREE.Color(1.5, 1.15, 0.9) : new THREE.Color(0x120e12) } }]),
        vertexShader: PARTICLE_VERTEX, fragmentShader: PARTICLE_FRAGMENT,
        transparent: true, depthWrite: false, fog: true,
        blending: kind === 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      material.uniforms.map.value = this.textures[kind];
      material.userData.noToon = true;
      this.materials.push(material);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = kind === 0 ? 4 : 3; // smoke first, fire over it
      mesh.userData.noToon = true;
      this.object.add(mesh);
      return mesh;
    });
    quad.dispose();
    this.meshes = [made[0], made[1]];
  }

  private random() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; }

  private spawn(kind: 0 | 1, at: THREE.Vector3, emitter: DungeonEmitter) {
    // free-slot search from a rotating hint (O(1) on average instead of scanning the pool)
    let particle: Particle | null = null;
    for (let tries = 0; tries < this.pool.length; tries += 1) {
      const candidate = this.pool[this.hint];
      this.hint = (this.hint + 1) % this.pool.length;
      if (!candidate.alive) { particle = candidate; break; }
    }
    if (!particle) return;
    const r = this.random, size = kind === 0 ? emitter.fireSize : emitter.smokeSize;
    const spread = kind === 0 ? size * 0.28 : size * 0.18;
    particle.alive = true; particle.kind = kind; particle.age = 0;
    particle.x = at.x + (r.call(this) - 0.5) * spread; particle.y = at.y + (kind === 0 ? 0 : size * 0.35); particle.z = at.z + (r.call(this) - 0.5) * spread;
    const rise = emitter.riseSpeed * (kind === 0 ? 0.9 : 1) * (0.75 + r.call(this) * 0.5);
    particle.vx = (r.call(this) - 0.5) * 0.25; particle.vz = (r.call(this) - 0.5) * 0.25; particle.vy = rise;
    particle.life = kind === 0 ? 0.55 + r.call(this) * 0.45 : 2.8 + r.call(this) * 1.8;
    particle.size = size * (kind === 0 ? 0.55 + r.call(this) * 0.35 : 0.45 + r.call(this) * 0.25);
    particle.grow = kind === 0 ? -0.35 : 0.9;
    particle.spin = r.call(this) * Math.PI * 2; particle.spinV = (r.call(this) - 0.5) * (kind === 0 ? 1.2 : 0.4);
  }

  /** `now` in ms (performance.now()); the first call only starts the clock. */
  update(camera: THREE.Camera, now: number) {
    const dt = this.last < 0 ? 0 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const cam = camera.position;
    for (const world of this.emitters) {
      const { emitter, position } = world;
      if (!emitter.enabled || position.distanceTo(cam) > FIRE_SMOKE_LIMITS.spawnDistance) { world.fireCarry = 0; world.smokeCarry = 0; continue; }
      if (emitter.fire) { world.fireCarry += emitter.rate * dt; while (world.fireCarry >= 1) { world.fireCarry -= 1; this.spawn(0, position, emitter); } }
      if (emitter.smoke) { world.smokeCarry += emitter.rate * 0.5 * dt; while (world.smokeCarry >= 1) { world.smokeCarry -= 1; this.spawn(1, position, emitter); } }
    }
    const counts = [0, 0];
    const far2 = FIRE_SMOKE_LIMITS.drawDistance ** 2;
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) { p.alive = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === 1) { p.vx += 0.12 * dt; p.vy *= 1 - 0.08 * dt; } // smoke drifts and slows
      p.spin += p.spinV * dt;
      const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > far2) continue;
      const t = p.age / p.life;
      let alpha = p.kind === 0 ? Math.min(1, t * 6) * (1 - t * 0.85) : Math.min(1, t * 3) * (1 - t) * 0.9;
      const near = FIRE_SMOKE_LIMITS.nearFade;
      if (d2 < near * near) { alpha *= Math.sqrt(d2) / near; if (alpha < 0.02) continue; }
      const size = p.size * (1 + p.grow * t);
      const attrs = this.attributes[p.kind];
      const i = counts[p.kind]++;
      attrs.offset.setXYZ(i, p.x, p.y, p.z);
      attrs.sizeAlpha.setXY(i, size, alpha);
      attrs.spin.setX(i, p.spin);
    }
    for (const kind of [0, 1] as const) {
      const attrs = this.attributes[kind];
      this.geometries[kind].instanceCount = counts[kind];
      attrs.offset.needsUpdate = attrs.sizeAlpha.needsUpdate = attrs.spin.needsUpdate = true;
      this.meshes[kind].visible = counts[kind] > 0;
    }
  }

  /** live particle counts (diagnostics) */
  get liveCount() { return this.pool.reduce((n, p) => n + (p.alive ? 1 : 0), 0); }

  dispose() {
    this.object.removeFromParent();
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
    this.textures.forEach((texture) => texture.dispose());
    this.emitters = [];
    this.pool.forEach((particle) => { particle.alive = false; });
  }
}
