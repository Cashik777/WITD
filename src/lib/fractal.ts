import type { Product } from '@/types/product'
import { THEMES, productThemes, type ThemeId } from './themes'

// The drawing behind a garment. Every piece has its own, worked out from its
// slug, so it never changes and a new product gets one without anybody drawing
// it. The piece's main theme picks the kind of fractal, the slug picks its
// numbers: how many arms, how they bend, how much each step shrinks.
//
// The figure is repeated larger and larger around one point, each time turned by
// the same angle, its lines growing with it.
//
// It has to stay easy on the eyes: it does not move, the shapes are few and
// plain, and the lines are as wide as the gaps between them, so that light and
// dark take half of the tile each. Earlier versions that moved, or had thin or
// dense lines, were tiring to look at.
const SCALES = [0.5, 1.2, 2.88]
// Half the drawing's width, enough to cover the corners of a tile.
const REACH = 340

type Point = [number, number]
type Random = () => number

function seedOf(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

// mulberry32
function randomFrom(seed: number): Random {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TAU = Math.PI * 2
const n = (v: number) => String(Math.round(v * 10) / 10)
const at = (angle: number, r: number, [x, y]: Point = [0, 0]): Point => [x + Math.cos(angle) * r, y + Math.sin(angle) * r]
const line = (...points: Point[]) => 'M' + points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')
const ring = ([x, y]: Point, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`
const polygon = (sides: number, center: Point, r: number, turn: number) =>
  line(...Array.from({ length: sides }, (_, i) => at(turn + (i * TAU) / sides, r, center))) + 'Z'

interface Figure {
  // One step of the drawing, between about 100 and 200 units from the center.
  d: string
  // Its own symmetry: turning by this changes nothing.
  arms: number
}

const between = (random: Random, min: number, max: number) => min + random() * (max - min)
const oneOf = <T,>(random: Random, list: T[]): T => list[Math.floor(random() * list.length)]
const around = (arms: number, draw: (angle: number) => string) =>
  Array.from({ length: arms }, (_, i) => draw((i * TAU) / arms - Math.PI / 2)).join('')

// Circles have no sides.
const shape = (sides: number, center: Point, r: number, turn: number) => (sides ? polygon(sides, center, r, turn) : ring(center, r))

// Every figure is plain shapes holding, touching or carrying smaller copies of
// themselves. A ring of them sits about 145 units from the center.
const MIDDLE = 145
const roomFor = (arms: number) => MIDDLE * Math.sin(Math.PI / arms)

const FIGURES: Record<ThemeId, (random: Random) => Figure> = {
  // Suns on a horizon: half circles, each with a smaller one rising inside it.
  awakening(random) {
    const arms = oneOf(random, [4, 5, 6, 7])
    const shrink = between(random, 0.42, 0.68)
    const count = oneOf(random, [2, 3])
    const r = roomFor(arms) * between(random, 0.86, 1.02)
    const half = (center: Point, size: number, angle: number) => {
      const [p, q] = [at(angle - Math.PI / 2, size, center), at(angle + Math.PI / 2, size, center)]
      return `M${n(p[0])} ${n(p[1])}A${n(size)} ${n(size)} 0 0 1 ${n(q[0])} ${n(q[1])}Z`
    }
    return {
      arms,
      d: around(arms, (angle) => Array.from({ length: count }, (_, i) => half(at(angle, MIDDLE - r * 0.4), r * shrink ** i, angle)).join('')),
    }
  },

  // Triangles let go one after another, each lighter and further out.
  freedom(random) {
    const arms = oneOf(random, [3, 4, 5, 6])
    const shrink = between(random, 0.42, 0.62)
    const drift = between(random, 0.2, 1.1) * oneOf(random, [1, -1])
    const spin = between(random, 0, 0.9) * oneOf(random, [1, -1])
    const size = Math.min(78, roomFor(arms) * between(random, 0.84, 1))
    const flight = (center: Point, r: number, angle: number, left: number): string =>
      shape(3, center, r, angle + spin * (2 - left)) +
      (left ? flight(at(angle + drift, r * (1.15 + shrink), center), r * shrink, angle + drift, left - 1) : '')
    return { arms, d: around(arms, (angle) => flight(at(angle, 128), size, angle, 1)) }
  },

  // Moments: circles, with smaller circles where they meet the next one.
  time(random) {
    const arms = oneOf(random, [4, 5, 6, 7])
    const shrink = between(random, 0.3, 0.48)
    const lean = between(random, -0.9, 0.9)
    const count = oneOf(random, [1, 2, 3])
    const r = roomFor(arms) * between(random, 0.7, 0.82)
    return {
      arms,
      d: around(arms, (angle) => {
        const center = at(angle, MIDDLE)
        const small = Array.from({ length: count }, (_, i) => ring(at(angle + lean + (i * TAU) / count, r * (1 + shrink), center), r * shrink))
        return ring(center, r) + small.join('')
      }),
    }
  },

  // A shape inside itself, a little turned each time: it seems to spin.
  illusion(random) {
    const sides = oneOf(random, [3, 4, 5, 6])
    const cut = between(random, 0.2, 0.5)
    const corner = Math.PI / sides
    // How far in, and how far round, the next one has to be to touch this one.
    const shrink = Math.hypot(1 - cut + cut * Math.cos(2 * corner), cut * Math.sin(2 * corner))
    const twist = Math.atan2(cut * Math.sin(2 * corner), 1 - cut + cut * Math.cos(2 * corner))
    const count = Math.min(sides > 4 ? 3 : 4, Math.round(Math.log(0.5) / Math.log(shrink)))
    const way = oneOf(random, [1, -1])
    const start = -Math.PI / 2 + between(random, 0, 0.5) * corner
    return {
      arms: sides,
      d: Array.from({ length: count }, (_, i) => shape(sides, [0, 0], 200 * shrink ** i, start + way * twist * i)).join(''),
    }
  },

  // Circles that share ground, each with a center of its own.
  unity(random) {
    const arms = oneOf(random, [5, 6, 7, 8])
    const r = roomFor(arms) * between(random, 0.98, 1.2)
    const inner = between(random, 0.2, 0.56)
    const lean = between(random, -1, 1) * (0.8 - inner)
    return { arms, d: around(arms, (angle) => ring(at(angle, MIDDLE), r) + ring(at(angle, MIDDLE + r * lean), r * inner)) }
  },

  // Every square leads to two more, and they are never quite the same size.
  choice(random) {
    const arms = oneOf(random, [3, 4, 5, 6])
    const [one, other] = [between(random, 0.34, 0.72), between(random, 0.34, 0.72)]
    const turned = oneOf(random, [0, 1])
    const r = Math.min(66, roomFor(arms) * between(random, 0.6, 0.78))
    const open = turned ? Math.PI / 2 : Math.PI / 4
    return {
      arms,
      d: around(arms, (angle) => {
        const center = at(angle, 122)
        const next = (side: number, size: number) => shape(4, at(angle + side * open, r * (1 + size), center), r * size, angle + open)
        return shape(4, center, r, angle + open) + next(-1, one) + next(1, other)
      }),
    }
  },

  // A plain shape whose every side has grown a corner of its own.
  transformation(random) {
    // Not three: that draws a six-pointed star, which means something else.
    const arms = oneOf(random, [4, 5, 6, 7])
    const height = between(random, 0.26, 0.52)
    const cut = between(random, 0.24, 0.38)
    const bend = (a: Point, b: Point): Point[] => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      return [
        [a[0] + dx * cut, a[1] + dy * cut],
        [a[0] + dx / 2 + dy * height, a[1] + dy / 2 - dx * height],
        [b[0] - dx * cut, b[1] - dy * cut],
        b,
      ]
    }
    const corners = Array.from({ length: arms }, (_, i) => at((i * TAU) / arms - Math.PI / 2, 190))
    const inside = between(random, 0.32, 0.56)
    return {
      arms,
      d:
        line(...corners.flatMap((corner, i) => bend(corner, corners[(i + 1) % arms]))) +
        'Z' +
        polygon(arms, [0, 0], 190 * inside, -Math.PI / 2 + oneOf(random, [0, Math.PI / arms])),
    }
  },

  // The triangle of the WITD mark, looked at by a smaller one.
  observer(random) {
    const arms = oneOf(random, [3, 4, 5])
    const size = Math.min(100, roomFor(arms) * between(random, 0.84, 1))
    const shrink = between(random, 0.34, 0.6)
    const facing = oneOf(random, [0, Math.PI]) + between(random, -0.3, 0.3)
    const mark = (center: Point, r: number, turn: number) =>
      line(at(turn - 2.72, r * 1.1, center), at(turn - 0.42, r * 1.1, center), at(turn + Math.PI / 2, r * 0.6, center)) + 'Z'
    return {
      arms,
      d: around(arms, (angle) => {
        const turn = angle + Math.PI / 2 + facing
        const center = at(angle, MIDDLE)
        return mark(center, size, turn) + mark(at(turn - Math.PI / 2, size * (0.45 + 0.6 * shrink), center), size * shrink, turn)
      }),
    }
  },

  // One cell holding smaller cells of its own shape, corner to corner.
  consciousness(random) {
    const arms = oneOf(random, [3, 4, 5, 6])
    const sides = oneOf(random, [3, 4, 6])
    const inner = sides === 4 ? 4 : 3
    const shrink = sides === 4 ? between(random, 0.26, 0.36) : between(random, 0.3, 0.42)
    const turn = oneOf(random, [0, Math.PI / sides]) + between(random, -0.15, 0.15)
    const r = roomFor(arms) * between(random, 0.84, 0.96)
    return {
      arms,
      d: around(arms, (angle) => {
        const center = at(angle, MIDDLE)
        const small = Array.from({ length: inner }, (_, i) => angle + turn + (i * TAU) / inner)
        return shape(sides, center, r, angle + turn) + small.map((a) => shape(sides, at(a, r * (1 - shrink), center), r * shrink, a)).join('')
      }),
    }
  },

  // A circle and a square, each holding the other.
  balance(random) {
    const pairs = oneOf(random, [2, 3, 4])
    const other = oneOf(random, [3, 4, 4, 6])
    const hold = between(random, 0.4, 0.62)
    const turn = between(random, 0, 0.5) * (TAU / other)
    const r = roomFor(pairs * 2) * between(random, 0.8, 0.94)
    return {
      arms: pairs,
      d: around(pairs, (angle) => {
        const [a, b] = [at(angle, MIDDLE), at(angle + Math.PI / pairs, MIDDLE)]
        return ring(a, r) + shape(other, a, r * hold, angle + turn) + shape(other, b, r, angle + turn) + ring(b, r * hold * (other === 3 ? 0.7 : 1))
      }),
    }
  },
}

interface Outline {
  d: string
  points: Point[]
  // Radius of the circle that fits inside.
  room: number
}

// The shapes of a drawing one by one, circles as many short sides.
function outlinesOf(d: string): Outline[] {
  return d.split(/(?=M)/).map((part) => {
    const points: Point[] = []
    for (const [, command, numbers] of part.matchAll(/([MLAa])([^MLAaZ]*)/g)) {
      const v = numbers.split(/[ L]/).map(Number)
      const to: Point = [v[v.length - 2], v[v.length - 1]]
      if (command === 'M' || command === 'L') points.push(to)
      else {
        // Half a circle, always the same way round.
        const from = points[points.length - 1]
        const end: Point = command === 'a' ? [from[0] + to[0], from[1] + to[1]] : to
        const middle: Point = [(from[0] + end[0]) / 2, (from[1] + end[1]) / 2]
        const start = Math.atan2(from[1] - middle[1], from[0] - middle[0])
        const way = command === 'a' ? -1 : 1
        for (let i = 1; i <= 7; i++) points.push(at(start + (way * i * Math.PI) / 7, v[0], middle))
      }
    }
    if (/Z|a/.test(part)) points.push(points[0])
    let [area, length] = [0, 0]
    for (let i = 1; i < points.length; i++) {
      const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]]
      area += (x1 * y2 - x2 * y1) / 2
      length += Math.hypot(x2 - x1, y2 - y1)
    }
    return { d: part, points, room: (2 * Math.abs(area)) / length }
  })
}

// Places on a tile that the garment leaves free.
const FREE: Point[] = []
for (let x = -195; x <= 195; x += 30) for (let y = -240; y <= 240; y += 30) if (Math.abs(x) > 115 || Math.abs(y) > 175) FREE.push([x, y])

// The line width at which exactly half of those places are covered. Runs for
// every garment on a page, so it sticks to plain numbers.
function halfWidth(outlines: Outline[], turn: number): number {
  // Per side: where it starts, where it goes, one over its length squared.
  const sides: number[] = []
  for (const { points } of outlines) {
    for (let k = 1; k < points.length; k++) {
      const [ax, ay] = points[k - 1]
      const [dx, dy] = [points[k][0] - ax, points[k][1] - ay]
      sides.push(ax, ay, dx, dy, 1 / (dx * dx + dy * dy || 1))
    }
  }
  const steps = SCALES.map((scale, i) => {
    const angle = (-turn * i * Math.PI) / 180
    return [Math.cos(angle) / scale, Math.sin(angle) / scale]
  })
  const distances = FREE.map(([x, y]) => {
    let nearest = Infinity
    for (const [cos, sin] of steps) {
      const px = x * cos - y * sin
      const py = x * sin + y * cos
      for (let k = 0; k < sides.length; k += 5) {
        const [ox, oy] = [px - sides[k], py - sides[k + 1]]
        const [dx, dy] = [sides[k + 2], sides[k + 3]]
        const t = Math.max(0, Math.min(1, (ox * dx + oy * dy) * sides[k + 4]))
        const [ex, ey] = [ox - t * dx, oy - t * dy]
        nearest = Math.min(nearest, ex * ex + ey * ey)
      }
    }
    return nearest
  }).sort((a, b) => a - b)
  return 2 * Math.sqrt(distances[distances.length >> 1])
}

const drawn = new Map<string, Record<string, string>>()

// The CSS variable for the box the photo sits in; hooks/useFractal.ts puts it there.
export function fractal(key: string, theme: ThemeId): Record<string, string> {
  const id = `${theme}/${key}`
  const known = drawn.get(id)
  if (known) return known
  const random = randomFrom(seedOf(key))
  const { d, arms } = FIGURES[theme](random)
  // Half a gap between two arms at most: further is the same as coming back.
  const turn = (360 / arms) * oneOf(random, [0, 0.5, 0.25, -0.25, 0.5])
  const copies = SCALES.map((scale, i) => `<use href='#f' transform='rotate(${n(turn * i)}) scale(${scale})'/>`).join('')
  const outlines = outlinesOf(d)
  const width = halfWidth(outlines, turn)
  // A shape too small to keep a hole inside its own line is drawn solid.
  const small = (outline: Outline) => outline.room < width * 0.8
  const solid = outlines.filter(small).map((outline) => outline.d).join('')
  const open = outlines.filter((outline) => !small(outline)).map((outline) => outline.d).join('')
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-REACH} ${-REACH} ${2 * REACH} ${2 * REACH}' fill='none' stroke='#F4F2EC' stroke-width='${n(width)}' ><defs><g id='f'><path d='${open}'/><path d='${solid}' fill='#F4F2EC' stroke='none'/></g></defs><g opacity='.1'>${copies}</g></svg>`
  const style = { '--art': `url("data:image/svg+xml,${svg.replace(/[#<>]/g, encodeURIComponent)}")` }
  drawn.set(id, style)
  return style
}

const themeOf = (product: Pick<Product, 'slug' | 'tags'>): ThemeId =>
  productThemes(product)[0] ?? THEMES[seedOf(product.slug) % THEMES.length]

// Also for things that are not products (a category, say): any slug will do.
export function productFractal(product: Pick<Product, 'slug' | 'tags'>): Record<string, string> {
  return fractal(product.slug, themeOf(product))
}

// Changes only when the drawing does.
export const fractalSeed = (product: Pick<Product, 'slug' | 'tags'>) => `${themeOf(product)}/${product.slug}`
