/** Sprites do jogo do Game Boy: desenhados a partir de linhas ASCII e renderizados como SVG nítido. */
const SPRITES = {
  fly: [
    '#.......#',
    '.#.###.#.',
    '..#####..',
    '.#.###.#.',
    '#.......#',
  ],
  moth: [
    '.##....##.',
    '####..####',
    '##########',
    '##########',
    '.########.',
    '..######..',
    '...####...',
    '....##....',
  ],
  ship: [
    '......#......',
    '.....###.....',
    '.....###.....',
    '....#####....',
    '.#..#####..#.',
    '.##.#####.##.',
    '.###########.',
    '####.###.####',
    '##...###...##',
    '#....#.#....#',
  ],
} as const;

type SpriteKind = keyof typeof SPRITES;

const PATHS = Object.fromEntries(
  (Object.keys(SPRITES) as SpriteKind[]).map((k) => {
    const rows = SPRITES[k];
    let d = '';
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/#+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`;
    });
    return [k, { d, w: rows[0].length, h: rows.length }];
  }),
) as Record<SpriteKind, { d: string; w: number; h: number }>;

export function spritePath(kind: SpriteKind) {
  return PATHS[kind];
}
