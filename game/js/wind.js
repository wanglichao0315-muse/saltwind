// Wind: a slow-veering breeze with gusts. Everything that sails reads the
// wind through here, and the HUD compass draws from the same numbers.

export class Wind {
  constructor() {
    this.dir = -0.7;          // direction the wind blows TOWARD, radians
    this.speed = 9;           // knots
    this.baseDir = -0.7;
    this.baseSpeed = 9;
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    // Veer on two slow sine waves so the breeze breathes but never spins.
    this.dir = this.baseDir + Math.sin(this.t * 0.021) * 0.55 + Math.sin(this.t * 0.0083 + 1.7) * 0.35;
    const gust = Math.sin(this.t * 0.11) * 1.6 + Math.sin(this.t * 0.043 + 0.5) * 1.1;
    this.speed = Math.max(4, Math.min(16, this.baseSpeed + gust));
  }

  // How well a ship on `heading` uses this wind: 1 on a reach or a run,
  // poor close-hauled, and next to nothing head-to-wind (in irons).
  pointOfSail(heading) {
    const from = this.dir + Math.PI;               // where the wind comes FROM
    let a = Math.abs(normAngle(heading - from));   // 0 = sailing into the wind's eye
    if (a < 0.62) return 0.07;                     // in irons
    if (a < 1.15) return 0.45 + (a - 0.62) * 0.6;  // close haul
    if (a < 2.2) return 1.0;                       // reach: the fast point
    return 0.9;                                    // run
  }

  inIrons(heading) {
    const from = this.dir + Math.PI;
    return Math.abs(normAngle(heading - from)) < 0.62;
  }

  compassName() {
    const names = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    const from = this.dir + Math.PI;
    const idx = Math.round(((from % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
    return names[idx];
  }
}

export function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
