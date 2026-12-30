import * as THREE from "three";
import type { GeneratedCampus } from "../types";
import { GameAudio } from "./audio";
import {
  canDetonate,
  createScoreState,
  destructionPercent,
  isFever,
  MAX_CHARGES,
  registerHit,
  scoreFor,
  type ScoreState,
} from "./rules";
import { weaponById, type Weapon } from "./weapons";

export type { Weapon };

export type GameHud = {
  score: number;
  destruction: number;
  charges: number;
  combo: number;
  fever: boolean;
  feverLeft: number;
  cooldown: number;
  weapon: Weapon;
};

type Debris = {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
};

type Charge = { x: number; z: number; mesh: THREE.Mesh };

export class SmashGame {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private campus: GeneratedCampus;
  private alive: boolean[];
  private mesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private ground: THREE.Mesh;
  private charges: Charge[] = [];
  private debris: Debris[] = [];
  private debrisPool: THREE.Mesh[] = [];
  private audio: GameAudio;
  private weapon: Weapon = "ball";
  private score = 0;
  private destroyed = 0;
  private scoring: ScoreState = createScoreState();
  private coolUntil: Partial<Record<Weapon, number>> = {};
  private shake = 0;
  private yaw = 0.7;
  private pitch = 0.72;
  private dist = 78;
  private target = new THREE.Vector3();
  private running = false;
  private raf = 0;
  private last = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private drag = { active: false, moved: false, x: 0, y: 0, pinch: 0 };
  private onHud: (hud: GameHud) => void;
  private clock = 0;

  constructor(canvas: HTMLCanvasElement, campus: GeneratedCampus, audio: GameAudio, onHud: (hud: GameHud) => void) {
    this.canvas = canvas;
    this.campus = campus;
    this.audio = audio;
    this.onHud = onHud;
    this.alive = campus.voxels.map(() => true);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x8fb7d8, 1);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.scene.fog = new THREE.Fog(0x8fb7d8, 700, 1400);
    this.scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x6b7a4a, 1.05));
    const sun = new THREE.DirectionalLight(0xfff1d0, 1.15);
    sun.position.set(40, 70, 20);
    this.scene.add(sun);

    this.ground = this.makeGround();
    this.scene.add(this.ground);
    this.mesh = this.makeBuildings();
    this.scene.add(this.mesh);
    this.makeRoads();
    this.fitCamera();
    this.bind();
    this.resize();
    this.emit();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      this.clock += dt;
      this.tick(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.unbind();
    this.renderer.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }

  setWeapon(weapon: Weapon): void {
    this.weapon = weapon;
    this.emit();
  }

  detonate(): boolean {
    if (!canDetonate(this.charges.length)) return false;
    const pts = this.charges.splice(0, this.charges.length);
    const spec = weaponById("dyna")!;
    pts.forEach((c, i) => {
      window.setTimeout(() => {
        if (!this.running) return;
        this.scene.remove(c.mesh);
        this.smashAt(c.x, c.z, spec.radius, spec.power);
        if (i === pts.length - 1) this.audio.boom();
      }, 50 + i * 140);
    });
    this.shake = Math.max(this.shake, 0.7);
    this.emit();
    return true;
  }

  coolLeft(id: Weapon = this.weapon): number {
    if (isFever(this.scoring, this.clock)) return 0;
    return Math.max(0, (this.coolUntil[id] ?? 0) - this.clock);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  hud(): GameHud {
    const fever = isFever(this.scoring, this.clock);
    return {
      score: this.score,
      destruction: destructionPercent(this.destroyed, this.campus.voxels.length),
      charges: this.charges.length,
      combo: this.scoring.combo,
      fever,
      feverLeft: Math.max(0, this.scoring.feverUntil - this.clock),
      cooldown: this.coolLeft(),
      weapon: this.weapon,
    };
  }

  private makeGround(): THREE.Mesh {
    const shape = new THREE.Shape();
    const ring = this.campus.ground;
    if (ring.length >= 3) {
      shape.moveTo(ring[0].x, -ring[0].z);
      for (let i = 1; i < ring.length; i++) shape.lineTo(ring[i].x, -ring[i].z);
    } else {
      shape.moveTo(-50, -40);
      shape.lineTo(50, -40);
      shape.lineTo(50, 40);
      shape.lineTo(-50, 40);
    }
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0x6f9a55 });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = 1;
    mat.polygonOffsetUnits = 1;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.02;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshLambertMaterial({ color: 0x7ea36a }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = -0.08;
    this.scene.add(pad);
    return mesh;
  }

  private makeRoads(): void {
    const mat = new THREE.MeshLambertMaterial({ color: 0x8d8a84 });
    for (const road of this.campus.roads) {
      for (let i = 1; i < road.length; i++) {
        const a = road[i - 1];
        const b = road[i];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.5) continue;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 2.4), mat);
        mesh.position.set((a.x + b.x) / 2, 0.04, (a.z + b.z) / 2);
        mesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        this.scene.add(mesh);
      }
    }
  }

  private makeBuildings(): THREE.InstancedMesh {
    const cell = this.campus.cell;
    const geo = new THREE.BoxGeometry(cell * 0.92, cell * 0.92, cell * 0.92);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, this.campus.voxels.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const color = new THREE.Color();
    this.campus.voxels.forEach((v, i) => {
      this.dummy.position.set(v.x, v.y, v.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      color.set(this.voxelColor(v.buildingId, v.wall, v.roof, v.y));
      mesh.setColorAt(i, color);
    });
    mesh.instanceColor!.needsUpdate = true;
    return mesh;
  }

  private voxelColor(buildingId: number, wall: boolean, roof: boolean, y: number): number {
    const building = this.campus.buildings.find((b) => b.id === buildingId);
    const kind = building?.kind ?? "yes";
    if (roof) return kind === "dormitory" ? 0x4d6278 : 0x8a4b3a;
    if (wall && Math.floor(y / this.campus.cell) % 2 === 1) return 0xd9c7a2;
    if (kind === "dormitory") return 0xc5d0dc;
    if (kind === "gymnasium" || kind === "sports_hall") return 0xd7c27a;
    return 0xe6d3b0;
  }

  private fitCamera(): void {
    const centers = this.campus.buildings.map((building) => {
      const x = building.ring.reduce((s, p) => s + p.x, 0) / building.ring.length;
      const z = building.ring.reduce((s, p) => s + p.z, 0) / building.ring.length;
      return { x, z };
    });
    const mx = centers.map((c) => c.x).sort((a, b) => a - b)[Math.floor(centers.length / 2)] ?? 0;
    const mz = centers.map((c) => c.z).sort((a, b) => a - b)[Math.floor(centers.length / 2)] ?? 0;
    const main = centers.filter((c) => Math.hypot(c.x - mx, c.z - mz) < 180);
    const focus = main.length ? main : centers;
    const cx = focus.reduce((s, c) => s + c.x, 0) / Math.max(1, focus.length);
    const cz = focus.reduce((s, c) => s + c.z, 0) / Math.max(1, focus.length);
    this.target.set(cx, 4, cz);
    let span = 80;
    for (const c of focus) span = Math.max(span, Math.hypot(c.x - cx, c.z - cz) * 2 + 50);
    const fov = (this.camera.fov * Math.PI) / 180;
    this.dist = Math.min(280, Math.max(64, (span * 0.62) / Math.tan(fov / 2)));
  }

  private bind(): void {
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
    this.canvas.addEventListener("pointercancel", this.onUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("resize", this.onResize);
  }

  private unbind(): void {
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.canvas.removeEventListener("pointercancel", this.onUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("resize", this.onResize);
  }

  private onResize = (): void => this.resize();

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.dist = clamp(this.dist + e.deltaY * 0.08, 36, 900);
  };

  private onDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.drag = { active: true, moved: false, x: e.clientX, y: e.clientY, pinch: 0 };
    } else if (this.pointers.size === 2) {
      this.drag.pinch = this.pinchDist();
      this.drag.moved = true;
    }
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId)!;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const next = this.pinchDist();
      if (this.drag.pinch) this.dist = clamp(this.dist * (this.drag.pinch / next), 36, 900);
      this.drag.pinch = next;
      this.drag.moved = true;
      return;
    }
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    if (Math.hypot(dx, dy) > 8) this.drag.moved = true;
    if (this.drag.moved) {
      this.yaw -= (e.clientX - prev.x) * 0.005;
      this.pitch = clamp(this.pitch + (e.clientY - prev.y) * 0.004, 0.18, 1.25);
    }
  };

  private onUp = (e: PointerEvent): void => {
    const start = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0 && start && !this.drag.moved) {
      this.audio.unlock();
      this.tap(e.clientX, e.clientY);
    }
    if (this.pointers.size < 2) this.drag.pinch = 0;
  };

  private pinchDist(): number {
    const pts = [...this.pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  private tap(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObject(this.mesh, false);
    const live = hits.find((h) => h.instanceId !== undefined && this.alive[h.instanceId]);
    const hit = live ?? ray.intersectObject(this.ground, false)[0];
    if (!hit) return;
    const aimed = this.aimPoint(hit.point.x, hit.point.z);
    if (!aimed) return;
    const x = aimed.x;
    const z = aimed.z;
    const spec = weaponById(this.weapon);
    if (!spec) return;
    if (this.coolLeft(spec.id) > 0) return;
    if (spec.plants) {
      this.plant(x, z);
      return;
    }
    if (spec.cooldown > 0 && !isFever(this.scoring, this.clock)) {
      this.coolUntil[spec.id] = this.clock + spec.cooldown;
    }
    this.smashAt(x, z, spec.radius, spec.power);
    if (spec.bounceRadius) this.smashAt(x, z, spec.bounceRadius, spec.power * 0.75, false);
    if (spec.bursts) {
      for (let i = 0; i < spec.bursts; i++) {
        const angle = (i / spec.bursts) * Math.PI * 2;
        this.smashAt(x + Math.cos(angle) * 8, z + Math.sin(angle) * 8, 6.4, 1, false);
      }
    }
    this.audio.hit(spec.power);
  }

  private aimPoint(x: number, z: number): { x: number; z: number } | null {
    let best = Infinity;
    let point: { x: number; z: number } | null = null;
    this.campus.voxels.forEach((v, i) => {
      if (!this.alive[i]) return;
      const d = (v.x - x) * (v.x - x) + (v.z - z) * (v.z - z);
      if (d < best) {
        best = d;
        point = { x: v.x, z: v.z };
      }
    });
    if (!point || best > 28 * 28) return null;
    return point;
  }

  private plant(x: number, z: number): void {
    if (this.charges.length >= MAX_CHARGES) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 1.1, 8),
      new THREE.MeshLambertMaterial({ color: 0xc0392b }),
    );
    mesh.position.set(x, 0.7, z);
    this.scene.add(mesh);
    this.charges.push({ x, z, mesh });
    this.audio.ui();
    this.emit();
  }

  private smashAt(x: number, z: number, radius: number, power: number, combo = true): void {
    const now = this.clock;
    const beforeFever = isFever(this.scoring, now);
    let n = 0;
    const r2 = radius * radius;
    this.campus.voxels.forEach((v, i) => {
      if (!this.alive[i]) return;
      const dx = v.x - x;
      const dz = v.z - z;
      if (dx * dx + dz * dz <= r2) {
        this.alive[i] = false;
        this.hideVoxel(i);
        this.spawnDebris(v.x, v.y, v.z, dx, dz);
        n++;
      }
    });
    if (!n) return;
    this.destroyed += n;
    if (combo) this.scoring = registerHit(this.scoring, now);
    this.score += scoreFor(n, this.scoring, now);
    this.shake = Math.max(this.shake, 0.18 * power);
    if (!beforeFever && isFever(this.scoring, now)) {
      this.coolUntil = {};
      this.audio.fever();
    }
    this.emit();
  }

  private hideVoxel(i: number): void {
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private spawnDebris(x: number, y: number, z: number, dx: number, dz: number): void {
    if (this.debris.length > 48) return;
    const mesh = this.debrisPool.pop() ?? new THREE.Mesh(
      new THREE.BoxGeometry(this.campus.cell * 0.35, this.campus.cell * 0.35, this.campus.cell * 0.35),
      new THREE.MeshLambertMaterial({ color: 0xc4b49a }),
    );
    mesh.visible = true;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    const kick = 8 + Math.random() * 10;
    const len = Math.hypot(dx, dz) || 1;
    this.debris.push({
      mesh,
      vx: (dx / len) * kick + (Math.random() - 0.5) * 4,
      vy: 6 + Math.random() * 8,
      vz: (dz / len) * kick + (Math.random() - 0.5) * 4,
      life: 0.7 + Math.random() * 0.4,
    });
  }

  private tick(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist + sx,
      this.target.y + Math.sin(this.pitch) * this.dist + sy,
      this.target.z + Math.cos(this.yaw) * cp * this.dist,
    );
    this.camera.lookAt(this.target);

    for (const c of this.charges) {
      c.mesh.position.y = 0.7 + Math.sin(this.clock * 8) * 0.08;
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vy -= 22 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += dt * 6;
      d.mesh.rotation.y += dt * 4;
      if (d.life <= 0 || d.mesh.position.y < -2) {
        this.scene.remove(d.mesh);
        d.mesh.visible = false;
        this.debrisPool.push(d.mesh);
        this.debris.splice(i, 1);
      }
    }

    if (this.scoring.combo > 0 && this.clock - this.scoring.lastHitAt > 3) {
      this.scoring = { ...this.scoring, combo: 0 };
    }
    this.emit();
    this.renderer.render(this.scene, this.camera);
  }

  private emit(): void {
    this.onHud(this.hud());
  }
}

function clamp(n: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, n));
}
