// the evening sky behind the ticket, shared by the 3D scene and the plain background shown while it loads
export const DUSK = [
    [0, '#150f33'],
    [0.55, '#3a2a6e'],
    [0.82, '#c77a8a'],
    [1, '#f2b48c'],
] as const

export const DUSK_GRADIENT = `linear-gradient(${DUSK.map(([at, color]) => `${color} ${at * 100}%`).join(', ')})`
