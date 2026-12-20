import { instances, meshPool } from '@typegpu/kit';
import { meshes } from '@typegpu/kit/geometry';
import type { TgpuRoot } from 'typegpu';
import { between, generator } from '../../random.ts';
import { ROCK, TOWER, TOWER_DARK } from './palette.ts';

/**
 * The tower and the rocks it stands on.
 *
 * The rocks are nearly black on purpose, as the specification says: a
 * silhouette reads and procedural rock geometry does not. They are turned
 * boxes, and at this light level that is all they need to be.
 *
 * The tower is a stack of cylinders of falling radius. From sixty metres the
 * steps between them do not read, and a cone would have cost a mesh of its
 * own.
 */

/** Where the tower stands, in metres. */
export const TOWER_AT = [-26, -58] as const;
/** The tower, from the water up. */
const SHAFT = { height: 20, foot: 3.3, head: 1.95, steps: 7 };
/** The gallery that rings the lantern, and the lantern room over it. */
const GALLERY = { radius: 2.7, height: 0.45 };
const LANTERN = { radius: 1.75, height: 3.1 };
/** The cap over the lantern. */
const CAP = { radius: 2.1, height: 1.4 };
/** How many rocks stand round the foot of the tower. */
const ROCKS = 9;
/**
 * How much of their own colour the rocks keep.
 *
 * The palette has them nearly black, which is right for a silhouette but
 * leaves nothing for the moon to catch, so at this light level they vanished
 * into the water rather than standing against it. This is still dark enough
 * that the shape reads and the surface does not.
 */
const STONE_FACE = 7;

/** The middle of the lantern room, where the beam starts and the lamp sits. */
export const LANTERN_AT: readonly [number, number, number] = [
  TOWER_AT[0],
  SHAFT.height + GALLERY.height + LANTERN.height / 2,
  TOWER_AT[1],
];

/** One rock: where it stands, how big it is, and how far the sea feels it. */
export interface Rock {
  readonly position: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly rotation: readonly [number, number, number, number];
  /** Half the rock's width across the water, which the surf gathers against. */
  readonly footing: number;
}

/**
 * Lays out the rocks: turned boxes, set low and crowded round the foot.
 *
 * Drawn once, at module load, because the water needs to know where they
 * stand to break on them, and both must agree.
 */
function layOutRocks(): Rock[] {
  const next = generator(19);
  const [x, z] = TOWER_AT;
  const rocks: Rock[] = [];
  for (let rock = 0; rock < ROCKS; rock++) {
    const angle = (rock / ROCKS) * Math.PI * 2 + between(next, -0.4, 0.4);
    const reach = between(next, 3.6, 14);
    const size = between(next, 4.5, 12.5);
    const lean = between(next, -0.35, 0.35);
    const scale = [
      size,
      size * between(next, 0.55, 1.15),
      size * between(next, 0.7, 1.3),
    ] as const;
    rocks.push({
      position: [
        x + Math.cos(angle) * reach,
        between(next, -0.6, 2.6),
        z + Math.sin(angle) * reach,
      ],
      scale,
      rotation: quaternion(between(next, 0, Math.PI), lean),
      // A turned box is somewhere between its half width and its diagonal
      footing: (scale[0] + scale[2]) * 0.3,
    });
  }
  return rocks;
}

/** Where every rock stands, which the sea reads to break on them. */
export const ROCKS_AT: readonly Rock[] = layOutRocks();

/** How much light the lantern room gives off itself, so the tower reads as a source. */
const GLASS = 1.3;
/**
 * How much of the stone's own colour the tower keeps.
 *
 * At full strength the shaft reads as a white post. The reference has it
 * nearly a silhouette, with only the lantern and one lit edge standing out.
 */
const STONE = 0.2;

export function createIsland(root: TgpuRoot, pool: meshPool.MeshPool) {
  const cylinder = pool.add(meshes.cylinder({ radius: 0.5, height: 1, radialSegments: 24 }));
  const box = pool.add(meshes.box());
  const island = instances.create(root, pool, { capacity: 32 });
  const [x, z] = TOWER_AT;

  // The shaft: cylinders of falling radius, which reads as a taper from here
  for (let step = 0; step < SHAFT.steps; step++) {
    const part = step / SHAFT.steps;
    const next = (step + 1) / SHAFT.steps;
    const radius = SHAFT.foot + (SHAFT.head - SHAFT.foot) * ((part + next) / 2);
    const height = SHAFT.height / SHAFT.steps;
    island.add(cylinder, {
      position: [x, part * SHAFT.height + height / 2, z],
      scale: [radius * 2, height, radius * 2],
      color: [TOWER[0] * STONE, TOWER[1] * STONE, TOWER[2] * STONE],
      roughness: 0.82,
    });
  }
  island.add(cylinder, {
    position: [x, SHAFT.height + GALLERY.height / 2, z],
    scale: [GALLERY.radius * 2, GALLERY.height, GALLERY.radius * 2],
    color: TOWER_DARK,
    roughness: 0.7,
  });
  // The glass of the lantern room, which gives the tower its own light
  island.add(cylinder, {
    position: [...LANTERN_AT],
    scale: [LANTERN.radius * 2, LANTERN.height, LANTERN.radius * 2],
    color: TOWER_DARK,
    roughness: 0.3,
    emission: [GLASS, GLASS * 0.84, GLASS * 0.58],
  });
  island.add(cylinder, {
    position: [x, LANTERN_AT[1] + LANTERN.height / 2 + CAP.height / 2, z],
    scale: [CAP.radius * 2, CAP.height, CAP.radius * 2],
    color: TOWER_DARK,
    roughness: 0.6,
  });

  for (const rock of ROCKS_AT) {
    island.add(box, {
      position: rock.position,
      scale: rock.scale,
      rotation: rock.rotation,
      color: [ROCK[0] * STONE_FACE, ROCK[1] * STONE_FACE, ROCK[2] * STONE_FACE],
      roughness: 0.95,
    });
  }

  return {
    // Thirty-odd instances: culling would cost a compute pass to save nothing
    renderer: island.renderer(),
    flush: () => island.flush(),
    destroy: () => island.destroy(),
  };
}

/** A turn of `yaw` about +y followed by a lean of `tilt` about +x, as a quaternion. */
function quaternion(yaw: number, tilt: number): [number, number, number, number] {
  const [sy, cy] = [Math.sin(yaw / 2), Math.cos(yaw / 2)];
  const [st, ct] = [Math.sin(tilt / 2), Math.cos(tilt / 2)];
  return [cy * st, sy * ct, -sy * st, cy * ct];
}
