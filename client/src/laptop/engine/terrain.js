import * as planck from "planck";

const CHUNK_WIDTH = 40;
const STEP = 1;

export function getTerrainHeight(x) {
  if (x <= 8) return 0;

  const introRamp = Math.min((x - 8) / 25, 1);
  const difficulty = 1 + Math.min(x / 600, 1.4);

  const bigHills = Math.sin(x * 0.065) * 3.0;
  const mediumBumps = Math.sin(x * 0.17 + 1.2) * 1.1;
  const smallRipples = Math.sin(x * 0.38 + 2.4) * 0.35;

  return (bigHills + mediumBumps + smallRipples) * introRamp * difficulty;
}

export class TerrainManager {
  constructor(world) {
    this.world = world;
    this.chunks = new Map();

    const wall = this.world.createBody();
    const wallFix = wall.createFixture(
      new planck.Edge(new planck.Vec2(-12, -5), new planck.Vec2(-12, 30)),
      { friction: 0.5 }
    );
    wallFix.setUserData("wall");
  }

  createChunk(chunkIndex) {
    if (this.chunks.has(chunkIndex)) return;

    const startX = chunkIndex * CHUNK_WIDTH;
    const points = [];
    const vertices = [];

    for (let i = 0; i <= CHUNK_WIDTH / STEP; i++) {
      const x = startX + i * STEP;
      const y = getTerrainHeight(x);
      points.push({ x, y });
      vertices.push(new planck.Vec2(x, y));
    }

    const body = this.world.createBody();
    const fix = body.createFixture(new planck.Chain(vertices, false), {
      friction: 1.0,
      restitution: 0.0,
    });
    fix.setUserData("ground");

    this.chunks.set(chunkIndex, { body, points });
  }

  update(carX) {
    const currentChunk = Math.floor(carX / CHUNK_WIDTH);
    const minChunk = Math.max(-1, currentChunk - 2);
    const maxChunk = currentChunk + 3;

    for (let i = minChunk; i <= maxChunk; i++) {
      this.createChunk(i);
    }

    for (const [index, chunk] of this.chunks.entries()) {
      if (index < minChunk - 1 || index > maxChunk + 1) {
        this.world.destroyBody(chunk.body);
        this.chunks.delete(index);
      }
    }
  }

  getChunks() {
    return Array.from(this.chunks.values());
  }
}