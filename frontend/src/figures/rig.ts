// Boneco articulado 2D (mesmo modelo, câmera e lado em todas as variantes).
// Ângulos em graus: 0 aponta para baixo, 90 para a frente (direita), 180 para cima, -90 para trás.

export type Pt = [number, number]
export type J = Record<string, Pt>

export const G = 190 // linha do chão
export const W = 240
export const H = 200

export const L = {
  torso: 48,
  neck: 6,
  head: 9.5,
  upper: 28,
  fore: 24,
  thigh: 40,
  shin: 38,
  foot: 13,
  heel: 4,
}

const RAD = Math.PI / 180

export const dir = (a: number): Pt => [Math.sin(a * RAD), Math.cos(a * RAD)]
export const add = (p: Pt, v: Pt, k = 1): Pt => [p[0] + v[0] * k, p[1] + v[1] * k]
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
export const len = (v: Pt) => Math.hypot(v[0], v[1])
export const norm = (v: Pt): Pt => {
  const l = len(v) || 1
  return [v[0] / l, v[1] / l]
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const lerpPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
export const angleOf = (v: Pt) => Math.atan2(v[0], v[1]) / RAD
export const lerpAngle = (a: number, b: number, t: number) => {
  const d = ((((b - a) % 360) + 540) % 360) - 180
  return a + d * t
}
export const mid = (a: Pt, b: Pt, k = 0.5): Pt => lerpPt(a, b, k)
/** Normal "anterior" de um segmento que aponta para baixo (perna, braço). */
export const frontOf = (a: Pt, b: Pt): Pt => {
  const d = norm(sub(b, a))
  return [d[1], -d[0]]
}

/** IK de dois segmentos. `bulge` indica para que lado a articulação deve apontar (ex.: joelho para a frente = [1, 0]). */
export function ik(root: Pt, target: Pt, l1: number, l2: number, bulge: Pt): [Pt, Pt] {
  const v = sub(target, root)
  const d0 = len(v) || 0.001
  const u: Pt = [v[0] / d0, v[1] / d0]
  const d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, d0))
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
  const A = Math.acos(Math.max(-1, Math.min(1, cosA)))
  const end = add(root, u, d)
  const m = mid(root, end)
  const cand = [1, -1].map((s) => {
    const c = Math.cos(A * s)
    const sn = Math.sin(A * s)
    return add(root, [u[0] * c - u[1] * sn, u[0] * sn + u[1] * c], l1)
  })
  const score = (p: Pt) => (p[0] - m[0]) * bulge[0] + (p[1] - m[1]) * bulge[1]
  const joint = score(cand[0]) >= score(cand[1]) ? cand[0] : cand[1]
  return [joint, end]
}

// ------------------------------------------------------------------ poses de perfil

export type Arm = { a: [number, number] } | { ik: Pt; bulge: Pt }
export type Leg = { a: [number, number, number] } | { ik: Pt; bulge: Pt; foot: number }

export interface SidePose {
  hip: Pt
  torso: number
  neck?: number
  arm: Arm
  armF?: Arm
  leg: Leg
  legF?: Leg
  prone?: boolean
}

export interface FrontLimb {
  ik: Pt
  bulge: Pt
  /** Cotovelo explícito (braço em escorço, apontando para a câmera). */
  el?: Pt
}

export interface FrontPose {
  pelvis: Pt
  shoulderHalf?: number // meia largura dos ombros (rotação do tronco estreita)
  shift?: number // deslocamento lateral dos ombros
  armR: FrontLimb // braço à direita da tela
  armL: FrontLimb
  kneeR: Pt
  kneeL: Pt
  ankleR: Pt
  ankleL: Pt
  seated?: boolean
}

export type Pose = SidePose | FrontPose
export const isFront = (p: Pose): p is FrontPose => 'pelvis' in p

function lerpArm(a: Arm, b: Arm, t: number): Arm {
  if ('a' in a && 'a' in b) return { a: [lerpAngle(a.a[0], b.a[0], t), lerpAngle(a.a[1], b.a[1], t)] }
  if ('ik' in a && 'ik' in b) return { ik: lerpPt(a.ik, b.ik, t), bulge: lerpPt(a.bulge, b.bulge, t) }
  return t < 0.5 ? a : b
}

function lerpLeg(a: Leg, b: Leg, t: number): Leg {
  if ('a' in a && 'a' in b)
    return { a: [lerpAngle(a.a[0], b.a[0], t), lerpAngle(a.a[1], b.a[1], t), lerpAngle(a.a[2], b.a[2], t)] }
  if ('ik' in a && 'ik' in b) return { ik: lerpPt(a.ik, b.ik, t), bulge: lerpPt(a.bulge, b.bulge, t), foot: lerpAngle(a.foot, b.foot, t) }
  return t < 0.5 ? a : b
}

function lf(a: FrontLimb, b: FrontLimb, t: number, elA: Pt, elB: Pt): FrontLimb {
  const out: FrontLimb = { ik: lerpPt(a.ik, b.ik, t), bulge: lerpPt(a.bulge, b.bulge, t) }
  if (a.el || b.el) out.el = lerpPt(elA, elB, t)
  return out
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  if (isFront(a) && isFront(b)) {
    const ja = solveFront(a)
    const jb = solveFront(b)
    return {
      pelvis: lerpPt(a.pelvis, b.pelvis, t),
      shoulderHalf: lerp(a.shoulderHalf ?? 17, b.shoulderHalf ?? 17, t),
      shift: lerp(a.shift ?? 0, b.shift ?? 0, t),
      armR: lf(a.armR, b.armR, t, ja.elR, jb.elR),
      armL: lf(a.armL, b.armL, t, ja.elL, jb.elL),
      kneeR: lerpPt(a.kneeR, b.kneeR, t),
      kneeL: lerpPt(a.kneeL, b.kneeL, t),
      ankleR: lerpPt(a.ankleR, b.ankleR, t),
      ankleL: lerpPt(a.ankleL, b.ankleL, t),
      seated: a.seated,
    }
  }
  const sa = a as SidePose
  const sb = b as SidePose
  return {
    hip: lerpPt(sa.hip, sb.hip, t),
    torso: lerpAngle(sa.torso, sb.torso, t),
    neck: lerpAngle(sa.neck ?? sa.torso, sb.neck ?? sb.torso, t),
    arm: lerpArm(sa.arm, sb.arm, t),
    armF: lerpArm(sa.armF ?? sa.arm, sb.armF ?? sb.arm, t),
    leg: lerpLeg(sa.leg, sb.leg, t),
    legF: lerpLeg(sa.legF ?? sa.leg, sb.legF ?? sb.leg, t),
    prone: sa.prone,
  }
}

// ------------------------------------------------------------------ cinemática direta

function armJoints(shoulder: Pt, arm: Arm): [Pt, Pt, Pt] {
  let elbow: Pt
  let wrist: Pt
  if ('a' in arm) {
    elbow = add(shoulder, dir(arm.a[0]), L.upper)
    wrist = add(elbow, dir(arm.a[1]), L.fore)
  } else {
    ;[elbow, wrist] = ik(shoulder, arm.ik, L.upper, L.fore, arm.bulge)
  }
  const hand = add(wrist, norm(sub(wrist, elbow)), 4)
  return [elbow, wrist, hand]
}

function legJoints(hip: Pt, leg: Leg): [Pt, Pt, Pt, Pt] {
  let knee: Pt
  let ankle: Pt
  let footA: number
  if ('a' in leg) {
    knee = add(hip, dir(leg.a[0]), L.thigh)
    ankle = add(knee, dir(leg.a[1]), L.shin)
    footA = leg.a[2]
  } else {
    ;[knee, ankle] = ik(hip, leg.ik, L.thigh, L.shin, leg.bulge)
    footA = leg.foot
  }
  const toe = add(ankle, dir(footA), L.foot)
  const heel = add(ankle, dir(footA), -L.heel)
  return [knee, ankle, toe, heel]
}

export function solveSide(p: SidePose): J {
  const d = dir(p.torso)
  const neck = add(p.hip, d, L.torso)
  const shoulder = add(p.hip, d, L.torso - 6)
  const head = add(neck, dir(p.neck ?? p.torso), L.neck + L.head)
  const [elbow, wrist, hand] = armJoints(shoulder, p.arm)
  const [elbowF, wristF, handF] = armJoints(shoulder, p.armF ?? p.arm)
  const [knee, ankle, toe, heel] = legJoints(p.hip, p.leg)
  const [kneeF, ankleF, toeF, heelF] = legJoints(p.hip, p.legF ?? p.leg)
  return { hip: p.hip, neck, shoulder, head, elbow, wrist, hand, elbowF, wristF, handF, knee, ankle, toe, heel, kneeF, ankleF, toeF, heelF }
}

export function solveFront(p: FrontPose): J {
  const sh = p.shoulderHalf ?? 17
  const shift = p.shift ?? 0
  const neck: Pt = [p.pelvis[0] + shift * 0.6, p.pelvis[1] - L.torso]
  const shR: Pt = [neck[0] + sh + shift * 0.4, neck[1] + 6]
  const shL: Pt = [neck[0] - sh + shift * 0.4, neck[1] + 6]
  const head: Pt = [neck[0], neck[1] - L.neck - L.head]
  const limb = (sh: Pt, a: FrontLimb): [Pt, Pt] => (a.el ? [a.el, a.ik] : ik(sh, a.ik, L.upper, L.fore, a.bulge))
  const [elR, wrR] = limb(shR, p.armR)
  const [elL, wrL] = limb(shL, p.armL)
  const hipR: Pt = [p.pelvis[0] + 9, p.pelvis[1]]
  const hipL: Pt = [p.pelvis[0] - 9, p.pelvis[1]]
  return {
    pelvis: p.pelvis,
    neck,
    head,
    shR,
    shL,
    elR,
    elL,
    wrR,
    wrL,
    handR: add(wrR, norm(sub(wrR, elR)), 4),
    handL: add(wrL, norm(sub(wrL, elL)), 4),
    hipR,
    hipL,
    knR: p.kneeR,
    knL: p.kneeL,
    anR: p.ankleR,
    anL: p.ankleL,
  }
}

// ------------------------------------------------------------------ contorno do tronco (perfil)

/** Polígono do tronco: perfil anterior/posterior ao longo do eixo quadril→pescoço. */
export function torsoPath(hip: Pt, torsoAngle: number, prone = false): string {
  const d = dir(torsoAngle)
  let n: Pt = [-d[1], d[0]] // anterior
  if (prone) n = [-n[0], -n[1]]
  const T = L.torso
  // [posição no eixo (0..1), recuo posterior, avanço anterior]
  const prof: [number, number, number][] = [
    [-0.16, 7, 5],
    [0, 11.5, 9],
    [0.3, 9.5, 9],
    [0.55, 10, 11],
    [0.74, 10, 12.5],
    [0.9, 8.5, 8],
    [1.0, 4, 3.5],
  ]
  const front = prof.map(([k, , f]) => add(add(hip, d, k * T), n, f))
  const back = prof.map(([k, b]) => add(add(hip, d, k * T), n, -b)).reverse()
  const pts = [...front, ...back]
  return smoothClosed(pts)
}

/** Caminho fechado suavizado (Catmull-Rom → Bézier). */
export function smoothClosed(pts: Pt[]): string {
  const n = pts.length
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`
  }
  return d + 'Z'
}

export const f = (n: number) => (Math.round(n * 10) / 10).toString()

// ------------------------------------------------------------------ tempo

export const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))

/**
 * Converte o tempo em progresso da repetição (0 = início/alongado, 1 = fim/contraído).
 * tempo = [pausa no início, ida, pausa no fim, volta] em segundos.
 */
export function repProgress(seconds: number, tempo: [number, number, number, number]): { t: number; phase: 'start' | 'up' | 'top' | 'down' } {
  const total = tempo.reduce((a, b) => a + b, 0)
  let s = seconds % total
  if (s < tempo[0]) return { t: 0, phase: 'start' }
  s -= tempo[0]
  if (s < tempo[1]) return { t: ease(s / tempo[1]), phase: 'up' }
  s -= tempo[1]
  if (s < tempo[2]) return { t: 1, phase: 'top' }
  s -= tempo[2]
  return { t: 1 - ease(s / tempo[3]), phase: 'down' }
}
