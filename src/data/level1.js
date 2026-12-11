// Level 1: "A Village in the Dark".
// One map shared by the 3D village and (later) the blueprint workspace.
// Units are metres. +x is east (right), +z is south (towards the camera), y is up.
// The back of the square (z < TERRACE_EDGE) is a raised stone terrace.

export const TERRACE_EDGE = -2;
export const TERRACE_HEIGHT = 1;

// Ground height at a point on the map.
export const groundY = z => (z < TERRACE_EDGE ? TERRACE_HEIGHT : 0);

export const level1 = {
  id: 'old-town',
  title: 'A Village in the Dark',
  bounds: { minX: -16, maxX: 16, minZ: -11, maxZ: 11 },

  // Rules for the blueprint puzzle.
  puzzle: {
    // Coins. Playtested: a straightforward full solution costs about 1,490, a fairly optimised
    // one about 1,380, and the best playtest so far came in at 1,130.
    budget: 1250,
    stars: [1250, 1200, 1150], // spend at or under these for 1, 2 or 3 stars
    maxSpan: 5,          // metres a single wire can reach between supports
    pole: { cost: 32, maxLines: 4 },
    feeders: 4,          // lines the substation can send out
    wires: {
      light: { name: 'Light wire', capacity: 4, costPerMetre: 7 },
      heavy: { name: 'Heavy cable', capacity: 10, costPerMetre: 18 },
    },
  },

  // The canal runs north–south on the lower level and comes out of an arch in the terrace wall.
  canal: { minX: 7, maxX: 9.5, minZ: TERRACE_EDGE, maxZ: 11, waterY: -0.55 },
  footbridgeZ: 4,

  // Stone stairs up to the terrace. Each flight is 2 m wide.
  stairs: [{ x: -1, z: TERRACE_EDGE + 1 }, { x: 1, z: TERRACE_EDGE + 1 }],

  // The power source sits at the front-left edge of town, so cables have a long way to go.
  substation: { id: 'substation', name: 'Old Mill Substation', x: -13, z: 7.2, supply: 24,
    sign: { title: 'Old Mill Substation', subtitle: 'DANGER · HIGH VOLTAGE', logo: 'bolt', board: '#33454c', height: 0.44 } },

  // Buildings that need power. w and d are counted in 2 m wall modules.
  // rot turns the whole building (0 means the front faces south, towards the camera).
  buildings: [
    {
      id: 'bakery', name: 'Bakery', demand: 4, x: -8, z: 3, w: 3, d: 2, rot: 0,
      storeys: [
        { style: 'brick', front: 'wDw', back: 'WWW', left: 'tW', right: 'Wt' },
        { style: 'grid', front: 'tww', back: 'WWW', left: 'WW', right: 'WW', shutters: true },
      ],
      roof: { ridge: 'x' }, awning: true, chimney: [1.2, -0.4],
      sign: { title: 'Honeycrust Bakery', subtitle: 'BREAD · BUNS · CAKES', logo: 'loaf', board: '#6b2b27', y: 3.42, height: 0.6, width: 4.2 },
    },
    {
      id: 'tailor', name: 'Tailor', demand: 3, x: -5, z: -6.5, w: 2, d: 2, rot: 0,
      storeys: [
        { style: 'brick', front: 'Dw', back: 'WW', left: 'WW', right: 'tW' },
        { style: 'grid', front: 'rr', back: 'WW', left: 'WW', right: 'WW', shutters: true },
      ],
      roof: { ridge: 'z' },
      sign: { title: 'Thimble & Thread', subtitle: 'TAILOR · MENDING', logo: 'scissors', board: '#2e4a3b' },
    },
    {
      id: 'inn', name: 'The Lantern Inn', demand: 4, x: 3.5, z: -6.5, w: 3, d: 2, rot: 0,
      storeys: [
        { style: 'brick', front: 'wDw', back: 'WWW', left: 'WW', right: 'WW' },
        { style: 'plaster', front: 'rtr', back: 'WWW', left: 'Wt', right: 'tW', shutters: true },
      ],
      roof: { ridge: 'x' }, chimney: [-1.8, -0.6],
      sign: { title: 'The Lantern Inn', subtitle: 'ROOMS · SUPPER · CIDER', logo: 'lantern', board: '#4a3324' },
    },
    {
      // A café with a flat roof terrace: tables, diners and fairy lights up top.
      id: 'cafe', name: 'The Moonlit Café', demand: 3, x: 12.5, z: -0.2, w: 2, d: 2, rot: 0,
      storeys: [{ style: 'plaster', front: 'Dw', back: 'WW', left: 'wW', right: 'Ww' }],
      roof: { type: 'terrace' }, awning: true, awningColours: ['#ece3cf', '#3d6b66'],
      sign: { title: 'The Moonlit Café', subtitle: 'COCOA · CAKE · LATE SUPPERS', logo: 'cup', board: '#2c4a47', y: 3.72, height: 0.46 },
    },
    {
      id: 'bookshop', name: 'The Goodnight Bookshop', demand: 3, x: 12.8, z: 6.8, w: 2, d: 2, rot: 0,
      storeys: [{ style: 'grid', front: 'wD', back: 'WW', left: 'wW', right: 'WW' }],
      roof: { ridge: 'z' },
      sign: { title: 'The Goodnight Bookshop', subtitle: 'STORIES FOR LONG EVENINGS', logo: 'book', board: '#24314d', height: 0.5 },
    },
  ],

  market: { id: 'market', name: 'Market Stall', demand: 2, x: 1.6, z: 3.4, rot: -0.15 },

  lamps: [
    { id: 'lamp_bakery', x: -3.9, z: 2.4 },
    { id: 'lamp_stairs', x: 3.0, z: -0.5 },
    { id: 'lamp_terrace_west', x: -9.2, z: -3.0 },
    { id: 'lamp_terrace_mid', x: -0.6, z: -3.4 },
    { id: 'lamp_canal', x: 6.2, z: 7.2 },
  ],

  // Trees. Big canopies will also block cables in the blueprint.
  trees: [
    { model: 'CommonTree_3', x: -13, z: -8.5, s: 0.95 },
    { model: 'Pine_1', x: -15.5, z: -4.5, s: 0.8 },
    { model: 'CommonTree_2', x: -0.8, z: -10.5, s: 0.9 },
    { model: 'CommonTree_4', x: 10.5, z: -9.5, s: 1.0 },
    { model: 'Pine_2', x: 15, z: -6, s: 0.9 },
    { model: 'CommonTree_1', x: 9.6, z: -6.6, s: 0.85, blocksCables: true, label: 'Elm' },
    { model: 'CommonTree_5', x: 3.5, z: 8.6, s: 0.85, blocksCables: true, label: 'Old oak' },
    { model: 'CommonTree_2', x: -14.5, z: 1.2, s: 0.85, blocksCables: true, label: 'Chestnut' },
    { model: 'Pine_3', x: -16.5, z: 10.5, s: 0.8 },
  ],

  // Villagers. Each one steps outside when their trigger (a building or lamp) is lit.
  // facing is a turn in radians: 0 looks towards the camera (+z), π looks away.
  people: {
    townsfolk: [
      { model: 'Baker', x: -7.15, z: 5.85, facing: 0.3, trigger: 'bakery' },
      // The postman walks his round of the lower square once the street lamp comes on.
      { model: 'Postman', trigger: 'lamp_bakery', speed: 0.9, path: [[-3, 0.8], [5.2, 0.8], [5.6, 5.8], [-2.6, 5.6]] },
      { model: 'Kid', x: 8.0, z: 4.45, lift: 0.13, facing: 0.2, trigger: 'lamp_canal' },
    ],
    background: [
      { model: 'CH_10_5_A_MC', x: 1.0, z: 5.15, facing: Math.PI + 0.2, trigger: 'market' },
      { model: 'CH_7_3_I_MC', x: 2.3, z: 5.25, facing: Math.PI - 0.3, trigger: 'market' },
      { model: 'Detective_1_5_D_MC', x: 1.3, z: -3.55, facing: Math.PI / 2 + 0.2, trigger: 'inn' },
      { model: 'CH_14_8_C_MC', x: 2.25, z: -3.4, facing: -Math.PI / 2 - 0.2, trigger: 'inn' },
      { model: 'CH_Police_7_2_A_MC', x: -3.6, z: -3.3, facing: Math.PI + 0.4, trigger: 'tailor' },
      { model: 'CH_12_5_B_MC', x: 11.9, z: 10.25, facing: Math.PI, trigger: 'bookshop' },
      { model: 'CH_1_1_B_MC', x: 6.5, z: 8.4, facing: Math.PI / 2, trigger: 'lamp_canal' },
    ],
    // Diners take the café's rooftop seats, in order.
    diners: ['CH_3_8_E_MC', 'CH_4_1_B_MC', 'CH_9_7_E_MC'],
    dinerTrigger: 'cafe',
  },

  // Purely decorative clutter. Heights come from groundY().
  decor: {
    // Models from the Fantasy Props kit: [name, x, z, scale, rotation, height above ground].
    props: [
      // Bakery: flour sacks and a display table under the awning.
      ['Bag', -11.4, 5.5, 1, 0.4], ['Bag', -11.75, 4.95, 0.9, 1.9],
      ['Table_Large', -6, 5.75, 0.5, 0],
      // Tailor and inn: benches, barrels and a cider barrel rack.
      ['Bench', -5.1, -3.75, 0.75, 0], ['Barrel', -2.6, -4.0, 1, 0.3], ['Bucket_Wooden_1', -2.1, -3.7, 1, 0],
      ['Bench', 5.4, -3.75, 0.75, 0], ['Barrel_Holder', 7.3, -4.3, 0.8, -0.4], ['Barrel', 6.4, -3.3, 1, 1.2],
      // Market: produce crates and a barrel of apples.
      ['FarmCrate_Apple', 3.95, 2.5, 1, -0.3], ['FarmCrate_Carrot', 4.25, 3.3, 1, 0.4], ['Barrel_Apples', -0.3, 4.3, 1, 0],
      // Bookshop: a table of books by the window and a crate of books by the door.
      ['Table_Large', 11.8, 9.5, 0.6, 0], ['BookGroup_Medium_1', 11.4, 9.55, 1, 0, 0.49], ['BookGroup_Medium_3', 12.25, 9.5, 1, 0.1, 0.49],
      ['Book_Stack_1', 11.05, 9.4, 1.3, 0.5, 0.49], ['Book_Stack_2', 12.75, 9.45, 1.3, 1.4, 0.49],
      ['Crate_Wooden', 15.2, 9.3, 0.55, 0.2], ['BookGroup_Small_1', 15.2, 9.3, 1.2, 0, 0.48], ['BookGroup_Small_2', 15.05, 9.3, 1.2, 0.1, 0.48],
      ['Book_Stack_2', 14.9, 9.75, 1.5, 0.8], ['Book_Stack_1', 15.5, 9.8, 1.5, 2.1],
      // Odds and ends.
      ['Crate_Wooden', -10.6, -4.5, 0.6, 0.2], ['Crate_Wooden', -4.6, 5.9, 0.55, 0.3], ['Barrel', -11.9, 2.3, 1, 0], ['Barrel', -11.3, 1.6, 1, 1],
      ['Barrel', 10.9, -2.6, 1, 0.5],
    ],
    breadBaskets: [[-6.4, 5.75, 0.43], [-5.6, 5.75, 0.43]],
    chalkboards: [
      { x: -8.95, z: 6.35, ry: 0.35, lines: [['Fresh', 40], ['loaves', 40], ['warm from', 26], ['the oven', 26]] },
      { x: 14.6, z: 10.3, ry: -0.3, lines: [['New', 40], ['stories', 38], ['for long', 26], ['evenings', 26]] },
      { x: 10.8, z: 2.6, ry: 0.4, lines: [['Cocoa', 40], ['& cake', 38], ['served', 26], ['till late', 26]] },
    ],
    boat: { x: 8.25, z: 8.6, ry: 0.12 },
    planters: [{ x: -10, z: 5.6, length: 1.4 }, { x: -4.2, z: -2.75, length: 2.2 }, { x: 4.8, z: -2.75, length: 2.2 }],
    bushes: [[-13.5, -2.6], [-11.2, -2.5], [-2.6, -2.6], [5.2, -2.4], [10.6, -2.4], [-15.3, 4.2], [10.4, 10.4],
      [-15.6, -6.5], [8.6, -4.6], [15.5, -2.5], [-1.5, 10.2], [15.6, 10.2], [-6.5, 10.3], [-9.8, 10.5],
      [1.8, 10.6], [6.2, 10.4], [-16.5, 7.2], [16.8, -9]],
    vines: [-13, -6.5, 4.8, 12],
    wagon: { x: -1.8, z: 7.6, ry: 2.1, s: 0.8 },
  },
};
