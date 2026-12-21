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
/**
 * The top of the tower, measured up from the head of the shaft.
 *
 * Three cylinders stacked made a white block on a post. What says lighthouse
 * at a glance is the silhouette: a deck that oversails the shaft, a railing
 * round it, glazing divided by bars, and a dome with a vent and a rod on it.
 * At sixty metres the lantern room is sixty pixels tall, so every one of
 * those reads.
 */
const CORBEL = { radius: 2.4, height: 0.4 };
const DECK = { radius: 3, height: 0.26 };
/** The railing: how many posts, how tall, and where the two rails sit. */
const RAIL = { posts: 18, radius: 2.82, height: 0.95, thickness: 0.075 };
/** The lantern room, and the bars that divide its glazing. */
const LANTERN = { radius: 1.78, height: 3, bars: 12 };
/**
 * Where the lens sits in the glazing, as a share of its height.
 *
 * A lantern is not lit evenly. The lens burns in a band at its middle and
 * the glass above and below it only catches what spills, which is what gives
 * the top of a lighthouse its waist of light.
 */
const LENS = { from: 0.26, to: 0.72 };
/** The dome over the lantern, in steps of falling radius, and what stands on it. */
const DOME = { radius: 2.05, height: 1.35, steps: 5, tip: 0.45 };
const VENT = { radius: 0.3, rod: 0.9 };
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

/** The height of the gallery floor, which the lantern room stands on. */
const FLOOR = SHAFT.height + CORBEL.height / 2 + DECK.height;
/** The middle of the lens, where the beam starts and the lamp sits. */
export const LANTERN_AT: readonly [number, number, number] = [
  TOWER_AT[0],
  FLOOR + LANTERN.height * ((LENS.from + LENS.to) / 2),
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
const GLASS = 3.4;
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
  // One ring, scaled: at this size the tube it gains with it is still a rail
  const ring = pool.add(meshes.torus({ radius: 1, tube: 0.03, ringSegments: 28, tubeSegments: 6 }));
  const ball = pool.add(meshes.sphere({ radius: 0.5, segments: 12, rings: 8 }));
  const island = instances.create(root, pool, { capacity: 128 });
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
  addTop(island, { cylinder, box, ring, ball });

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


/** The shapes the top is built from. */
interface Shapes {
  readonly cylinder: meshPool.Mesh;
  readonly box: meshPool.Mesh;
  readonly ring: meshPool.Mesh;
  readonly ball: meshPool.Mesh;
}

/**
 * Builds the top of the tower on to `island`.
 *
 * The corbel and deck that oversail the shaft, the railing round the
 * gallery, the glazing with its bars and its band of lens, and the dome with
 * a ventilator and a rod over it.
 */
function addTop(island: instances.Instances, shapes: Shapes) {
  const { cylinder, box, ring, ball } = shapes;
  const [x, z] = TOWER_AT;
  const stone = {
    color: [TOWER[0] * STONE, TOWER[1] * STONE, TOWER[2] * STONE] as const,
    roughness: 0.8,
  };
  const iron = { color: TOWER_DARK, roughness: 0.55 };

  // The deck oversails the shaft on a corbel, which is what gives the top
  // its shoulders
  island.add(cylinder, {
    position: [x, SHAFT.height + CORBEL.height / 2 - CORBEL.height / 2, z],
    scale: [CORBEL.radius * 2, CORBEL.height, CORBEL.radius * 2],
    ...stone,
  });
  island.add(cylinder, {
    position: [x, FLOOR - DECK.height / 2, z],
    scale: [DECK.radius * 2, DECK.height, DECK.radius * 2],
    ...stone,
  });

  // The railing: posts round the gallery with a hand rail and a mid rail
  for (let post = 0; post < RAIL.posts; post++) {
    const angle = (post / RAIL.posts) * Math.PI * 2;
    island.add(box, {
      position: [
        x + Math.cos(angle) * RAIL.radius,
        FLOOR + RAIL.height / 2,
        z + Math.sin(angle) * RAIL.radius,
      ],
      scale: [RAIL.thickness, RAIL.height, RAIL.thickness],
      ...iron,
    });
  }
  for (const height of [RAIL.height, RAIL.height * 0.55]) {
    island.add(ring, {
      position: [x, FLOOR + height, z],
      scale: [RAIL.radius, RAIL.radius, RAIL.radius],
      ...iron,
    });
  }

  // The glazing in three bands: the lens burns in the middle one and the
  // glass over and under it only catches what spills
  const glass = [
    { from: 0, to: LENS.from, level: 0.16 },
    { from: LENS.from, to: LENS.to, level: 1 },
    { from: LENS.to, to: 1, level: 0.22 },
  ];
  for (const band of glass) {
    const height = (band.to - band.from) * LANTERN.height;
    const glow = GLASS * band.level;
    island.add(cylinder, {
      position: [x, FLOOR + (band.from + band.to) * 0.5 * LANTERN.height, z],
      scale: [LANTERN.radius * 2, height, LANTERN.radius * 2],
      color: TOWER_DARK,
      roughness: 0.25,
      emission: [glow, glow * 0.84, glow * 0.58],
    });
  }
  // The bars that carry the glass, which break the lantern into panes
  for (let bar = 0; bar < LANTERN.bars; bar++) {
    const angle = (bar / LANTERN.bars) * Math.PI * 2;
    island.add(box, {
      position: [
        x + Math.cos(angle) * (LANTERN.radius + 0.04),
        FLOOR + LANTERN.height / 2,
        z + Math.sin(angle) * (LANTERN.radius + 0.04),
      ],
      scale: [0.1, LANTERN.height, 0.1],
      ...iron,
    });
  }
  for (const at of [0.01, 0.99]) {
    island.add(ring, {
      position: [x, FLOOR + at * LANTERN.height, z],
      scale: [LANTERN.radius + 0.06, LANTERN.radius + 0.06, LANTERN.radius + 0.06],
      ...iron,
    });
  }

  // The dome, stepped the way the shaft is, then the ventilator and the rod
  const roof = FLOOR + LANTERN.height;
  for (let step = 0; step < DOME.steps; step++) {
    const part = (step + 0.5) / DOME.steps;
    const height = DOME.height / DOME.steps;
    // Rounded rather than straight, so it reads as a dome and not a cone
    const radius = DOME.tip + (DOME.radius - DOME.tip) * Math.sqrt(1 - part * part);
    island.add(cylinder, {
      position: [x, roof + (step + 0.5) * height, z],
      scale: [radius * 2, height, radius * 2],
      ...iron,
    });
  }
  island.add(ball, {
    position: [x, roof + DOME.height + VENT.radius * 0.6, z],
    scale: [VENT.radius * 2, VENT.radius * 2, VENT.radius * 2],
    ...iron,
  });
  island.add(box, {
    position: [x, roof + DOME.height + VENT.radius * 1.2 + VENT.rod / 2, z],
    scale: [0.06, VENT.rod, 0.06],
    ...iron,
  });
}

/** A turn of `yaw` about +y followed by a lean of `tilt` about +x, as a quaternion. */
function quaternion(yaw: number, tilt: number): [number, number, number, number] {
  const [sy, cy] = [Math.sin(yaw / 2), Math.cos(yaw / 2)];
  const [st, ct] = [Math.sin(tilt / 2), Math.cos(tilt / 2)];
  return [cy * st, sy * ct, -sy * st, cy * ct];
}
