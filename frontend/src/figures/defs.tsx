import type { ReactNode } from 'react'
import type { Arm, FrontPose, J, Pose, Pt, SidePose } from './rig'
import { add, dir, len, norm, sub } from './rig'
import { Backrest, Base, Box, Cable, Circ, Dumbbell, Grip, Lever, Ln, Mat, Pad, Pivot, Plate, Pulley, Seat, Stack } from './equip'

export interface FigureDef {
  view: 'side' | 'front'
  kind: 'rep' | 'hold' | 'cycle'
  a?: Pose
  b?: Pose
  cycle?: (phi: number) => Pose
  period?: number
  tempo?: [number, number, number, number]
  back?: (j: J, t: number) => ReactNode
  mid?: (j: J, t: number) => ReactNode
  front?: (j: J, t: number) => ReactNode
  markers?: (ja: J, jb: J) => Record<number, Pt>
  ground?: boolean
}

/** Direção do tronco (d) e normal anterior (n). */
export function tn(j: J): { d: Pt; n: Pt } {
  const d = norm(sub(j.neck, j.hip))
  return { d, n: [-d[1], d[0]] }
}

const SEATED_LEG: SidePose['leg'] = { a: [82, 6, 90] }
const TAU = Math.PI * 2

// ------------------------------------------------------------------ cardio

function bikePose(phi: number): SidePose {
  const C: Pt = [130, 168]
  const R = 14
  const pedal = (th: number): Pt => [C[0] + R * Math.cos(th), C[1] + R * Math.sin(th)]
  const foot = (th: number) => 88 - 9 * Math.sin(th)
  const ankle = (th: number): Pt => {
    const fd = dir(foot(th))
    const p = pedal(th)
    return add(add(p, fd, -9), [fd[1], -fd[0]], 4)
  }
  return {
    hip: [96, 108],
    torso: 150,
    neck: 160,
    arm: { ik: [151, 97], bulge: [0, 1] },
    leg: { ik: ankle(phi), bulge: [1, -0.4], foot: foot(phi) },
    legF: { ik: ankle(phi + Math.PI), bulge: [1, -0.4], foot: foot(phi + Math.PI) },
  }
}

function recumbentPose(phi: number): SidePose {
  const C: Pt = [154, 146]
  const R = 14
  const foot = (th: number) => 165 + 9 * Math.sin(th)
  const ankle = (th: number): Pt => {
    const fd = dir(foot(th))
    const p: Pt = [C[0] + R * Math.cos(th), C[1] + R * Math.sin(th)]
    return add(add(p, fd, -9), [fd[1], -fd[0]], 4)
  }
  return {
    hip: [88, 142],
    torso: 200,
    neck: 188,
    arm: { ik: [98, 146], bulge: [-0.3, 0.3] },
    leg: { ik: ankle(phi), bulge: [0.2, -1], foot: foot(phi) },
    legF: { ik: ankle(phi + Math.PI), bulge: [0.2, -1], foot: foot(phi + Math.PI) },
  }
}

/** Marcha: ângulos de coxa/joelho; o quadril é ajustado para o pé de apoio tocar a lona. */
function gaitPose(phi: number, run: boolean): SidePose {
  const A = run ? 30 : 21
  const K = run ? 82 : 52
  const leg = (p: number): [number, number, number] => {
    const th = A * Math.sin(p)
    const k = (run ? 14 : 7) + K * Math.pow(Math.max(0, Math.cos(p)), 1.5)
    const sh = th - k
    return [th, sh, 90 + 0.45 * sh + (run ? 6 : 0)]
  }
  const l1 = leg(phi)
  const l2 = leg(phi + Math.PI)
  const ankleY = (l: [number, number, number]) => 40 * Math.cos((l[0] * Math.PI) / 180) + 38 * Math.cos((l[1] * Math.PI) / 180)
  const DECK = 171
  const hipY = DECK - 5 - Math.max(ankleY(l1), ankleY(l2)) - (run ? 3 * Math.max(0, Math.sin(2 * phi)) : 0)
  const sw = (run ? 32 : 17) * Math.sin(phi)
  const bend = run ? 92 : 26
  return {
    hip: [110, hipY],
    torso: run ? 171 : 178,
    neck: run ? 175 : 180,
    arm: { a: [-sw, -sw + bend] },
    armF: { a: [sw, sw + bend] },
    leg: { a: l1 },
    legF: { a: l2 },
  }
}

function treadmill(phi: number, run: boolean, j: J): ReactNode {
  const off = ((phi / TAU) * (run ? 30 : 22)) % 14
  return (
    <g>
      <Box x={34} y={171} w={168} h={11} r={5} c="eq" />
      <line x1={38} y1={171.5} x2={198} y2={171.5} className="f-belt" strokeDasharray="7 7" strokeDashoffset={off.toFixed(1)} />
      <Ln a={[44, 182]} b={[44, 188]} w={5} />
      <Ln a={[178, 182]} b={[178, 188]} w={5} />
      <Box x={180} y={160} w={30} h={22} r={7} c="eq" />
      <Ln a={[198, 162]} b={[184, 84]} w={6} />
      <Box x={164} y={70} w={40} h={15} r={4} c="eqdark" />
      <Cable pts={[[192, 86], [186, 110], j.hip]} />
    </g>
  )
}

function ellipticalPose(phi: number): SidePose {
  const C: Pt = [118, 160]
  const ped = (p: number): Pt => [C[0] + 20 * Math.cos(p), C[1] + 7 * Math.sin(p)]
  const a1 = add(ped(phi), [-3, -7])
  const a2 = add(ped(phi + Math.PI), [-3, -7])
  const hipY = Math.max(a1[1], a2[1]) - 72
  return {
    hip: [104 + 2 * Math.cos(phi), hipY],
    torso: 176,
    arm: { ik: [138 - 9 * Math.cos(phi), 84 + 2 * Math.sin(phi)], bulge: [0, 1] },
    armF: { ik: [138 + 9 * Math.cos(phi), 84 - 2 * Math.sin(phi)], bulge: [0, 1] },
    leg: { ik: a1, bulge: [1, -0.2], foot: 90 },
    legF: { ik: a2, bulge: [1, -0.2], foot: 90 },
  }
}

function stairPose(phi: number): SidePose {
  const ank = (p: number): Pt => [122 + 5 * Math.cos(p), 160 - 15 * (0.5 + 0.5 * Math.sin(p))]
  const a1 = ank(phi)
  const a2 = ank(phi + Math.PI)
  const hipY = Math.max(a1[1], a2[1]) - 74
  return {
    hip: [104, hipY],
    torso: 170,
    arm: { ik: [142, hipY - 2], bulge: [0, 1] },
    leg: { ik: a1, bulge: [1, -0.3], foot: 90 },
    legF: { ik: a2, bulge: [1, -0.3], foot: 90 },
  }
}

// ------------------------------------------------------------------ auxiliares de pose

/** Mãos presas a um ponto relativo ao tronco (ex.: abdominal na máquina). */
function torsoRelative(hip: Pt, torso: number, along: number, out: number): Pt {
  const d = dir(torso)
  const n: Pt = [-d[1], d[0]]
  return add(add(add(hip, d, 42), d, along), n, out)
}

function squatPose(hip: Pt, torso: number, ankle: Pt): SidePose {
  const d = dir(torso)
  const n: Pt = [-d[1], d[0]]
  const shoulder = add(hip, d, 42)
  const bar = add(add(shoulder, n, -7), d, 3)
  return {
    hip,
    torso,
    neck: torso + (torso < 170 ? 12 : 0),
    arm: { ik: add(bar, n, 2), bulge: [-0.4, 1] },
    leg: { ik: ankle, bulge: [1, -0.3], foot: 90 },
  }
}

const restOnThigh = (x: number): Arm => ({ ik: [x, 140], bulge: [0.2, 1] })

// ------------------------------------------------------------------ vista frontal

function seatedFront(over: Partial<FrontPose>): FrontPose {
  return {
    pelvis: [120, 141],
    armR: { ik: [146, 142], bulge: [1, 0] },
    armL: { ik: [94, 142], bulge: [-1, 0] },
    kneeR: [134, 152],
    kneeL: [106, 152],
    ankleR: [136, 185],
    ankleL: [104, 185],
    seated: true,
    ...over,
  }
}

function frontBench(backrest: boolean) {
  return (
    <g>
      <Base x1={70} x2={170} />
      {backrest && <Box x={100} y={84} w={40} h={62} r={9} c="padfill" />}
      <Ln a={[100, 150]} b={[96, 186]} w={5} />
      <Ln a={[140, 150]} b={[144, 186]} w={5} />
      <Box x={90} y={141} w={60} h={9} r={4} c="padfill" />
    </g>
  )
}

// ------------------------------------------------------------------ definições

export const FIGURES: Record<string, FigureDef> = {
  // ---------------------------------------------------------- bicicleta
  'bike-estacionaria': {
    view: 'side',
    kind: 'cycle',
    period: 1.15,
    cycle: bikePose,
    back: () => (
      <g>
        <Base x1={70} x2={182} />
        <Box x={66} y={183} w={22} h={5} r={2.5} c="eqdark" />
        <Box x={164} y={183} w={22} h={5} r={2.5} c="eqdark" />
      </g>
    ),
    mid: (j) => {
      const C: Pt = [130, 168]
      const far = add(j.ankleF, sub(j.toeF, j.ankleF), 0.7)
      return (
        <g>
          <Ln a={[112, 160]} b={[99, 114]} w={6} />
          <Box x={84} y={110} w={28} h={7} r={3.5} c="eqdark" />
          <Ln a={C} b={far} w={3.5} />
          <Box x={104} y={139} w={66} h={46} r={21} c="eq" />
          <Ln a={[160, 146]} b={[164, 94]} w={7} />
          <Ln a={[156, 96]} b={[171, 91]} w={5} />
          <Box x={156} y={78} w={20} h={11} r={3} c="eqdark" />
          <Circ p={C} r={6} c="pivot" />
          <Ln a={C} b={add(j.ankle, sub(j.toe, j.ankle), 0.7)} w={4} c="move" />
        </g>
      )
    },
    markers: () => ({ 1: [106, 134], 2: [172, 96] }),
  },
  'bike-reclinada': {
    view: 'side',
    kind: 'cycle',
    period: 1.2,
    cycle: recumbentPose,
    back: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Base x1={46} x2={190} />
          <Ln a={[92, 158]} b={[96, 186]} w={6} />
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} back={13} extra={10} />
        </g>
      )
    },
    mid: () => (
      <g>
        <Box x={66} y={148} w={46} h={9} r={4.5} c="padfill" />
        <Ln a={[96, 160]} b={[132, 168]} w={5} />
        <Box x={132} y={126} w={44} h={44} r={18} c="eq" />
        <Ln a={[160, 128]} b={[150, 86]} w={6} />
        <Box x={138} y={74} w={24} h={11} r={3} c="eqdark" />
        <Circ p={[154, 146]} r={5.5} c="pivot" />
      </g>
    ),
    front: (j) => <Grip p={j.wrist} />,
    markers: () => ({ 1: [104, 164] }),
  },
  // ---------------------------------------------------------- esteira
  'esteira-caminhada': {
    view: 'side',
    kind: 'cycle',
    period: 1.15,
    cycle: (p) => gaitPose(p, false),
    back: (j, t) => treadmill(t, false, j),
    front: () => <Ln a={[180, 108]} b={[146, 112]} w={4} />,
    markers: () => ({ 1: [196, 92] }),
  },
  'esteira-corrida': {
    view: 'side',
    kind: 'cycle',
    period: 0.72,
    cycle: (p) => gaitPose(p, true),
    back: (j, t) => treadmill(t, true, j),
    front: () => <Ln a={[180, 108]} b={[146, 112]} w={4} />,
    markers: () => ({ 1: [196, 92] }),
  },
  eliptico: {
    view: 'side',
    kind: 'cycle',
    period: 1.3,
    cycle: ellipticalPose,
    back: (j) => (
      <g>
        <Base x1={40} x2={196} />
        <Circ p={[56, 162]} r={22} c="eq" />
        <Ln a={[176, 186]} b={[168, 70]} w={6} />
        <Box x={154} y={58} w={28} h={12} r={3} c="eqdark" />
        <Lever a={[166, 128]} b={j.wristF} w={4} />
        <Ln a={[56, 162]} b={add(j.ankleF, [3, 7])} w={4} />
        <Box x={j.ankleF[0] - 9} y={j.ankleF[1] + 6} w={24} h={4} r={2} c="eqdark" />
      </g>
    ),
    mid: (j) => (
      <g>
        <Ln a={[56, 162]} b={add(j.ankle, [3, 7])} w={4} c="move" />
        <Box x={j.ankle[0] - 9} y={j.ankle[1] + 6} w={24} h={4} r={2} c="movefill" />
      </g>
    ),
    front: (j) => (
      <g>
        <Lever a={[166, 128]} b={j.wrist} w={4.5} />
        <Pivot p={[166, 128]} />
      </g>
    ),
  },
  escada: {
    view: 'side',
    kind: 'cycle',
    period: 1.4,
    cycle: stairPose,
    back: (_j, t) => {
      const off = ((t / TAU) * 15) % 15
      return (
        <g>
          <Base x1={56} x2={196} />
          <Ln a={[72, 186]} b={[150, 60]} w={7} />
          {[0, 1, 2, 3, 4].map((i) => {
            const y = 186 - i * 15 + off
            const x = 82 + i * 12 - off * 0.8
            return y < 186 && y > 118 ? <Box key={i} x={x} y={y - 4} w={56} h={5} r={2} c="eq" /> : null
          })}
          <Ln a={[150, 62]} b={[150, 110]} w={5} />
        </g>
      )
    },
    front: (j) => <Grip p={j.wrist} />,
  },

  // ---------------------------------------------------------- peito
  'supino-sentado-encosto': {
    view: 'side',
    kind: 'rep',
    a: { hip: [96, 141], torso: 186, neck: 182, arm: { ik: [117, 99], bulge: [-0.3, 1] }, leg: SEATED_LEG },
    b: { hip: [96, 141], torso: 186, neck: 182, arm: { ik: [142, 99], bulge: [0, 1] }, leg: SEATED_LEG },
    back: (_j, t) => (
      <g>
        <Base x1={22} x2={196} />
        <Stack x={26} top={34} lift={16 * t} />
        <Cable pts={[[37, 34], [128, 36]]} />
      </g>
    ),
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={14} />
          <Seat x={74} w={48} post={100} />
          <Circ p={[106, 170]} r={3} c="movefill" />
        </g>
      )
    },
    front: (j) => (
      <g>
        <Lever a={[128, 38]} b={j.wrist} w={5} />
        <Pivot p={[128, 38]} />
        <Grip p={j.wrist} r={4.4} />
      </g>
    ),
    markers: (ja) => ({ 1: [106, 170], 2: add(ja.wrist, [0, -12]) }),
  },
  'crucifixo-maquina': {
    view: 'front',
    kind: 'rep',
    a: seatedFront({ armR: { ik: [165, 75], bulge: [1, 1] }, armL: { ik: [75, 75], bulge: [-1, 1] } }),
    b: seatedFront({ armR: { ik: [130, 78], bulge: [1, 1], el: [143, 102] }, armL: { ik: [110, 78], bulge: [-1, 1], el: [97, 102] } }),
    back: (j) => (
      <g>
        {frontBench(true)}
        <Ln a={[120, 20]} b={[120, 40]} w={6} />
        <Ln a={[96, 26]} b={[144, 26]} w={6} />
        <Pivot p={[132, 30]} />
        <Pivot p={[108, 30]} />
        <Lever a={[132, 30]} b={j.wrR} w={3.5} />
        <Lever a={[108, 30]} b={j.wrL} w={3.5} />
      </g>
    ),
    front: (j) => (
      <g>
        <Ln a={j.elR} b={add(j.wrR, [0, -2])} w={9} c="move" />
        <Ln a={j.elL} b={add(j.wrL, [0, -2])} w={9} c="move" />
      </g>
    ),
    markers: (ja) => ({ 1: [152, 156], 2: add(ja.wrR, [10, -6]) }),
  },
  'supino-reto-barra': {
    view: 'side',
    kind: 'rep',
    a: { hip: [128, 143], torso: -90, neck: -90, arm: { ik: [97, 130], bulge: [0, 1] }, leg: { ik: [168, 185], bulge: [0, -1], foot: 90 } },
    b: { hip: [128, 143], torso: -90, neck: -90, arm: { ik: [89, 93], bulge: [0, 1] }, leg: { ik: [168, 185], bulge: [0, -1], foot: 90 } },
    tempo: [0.4, 1.0, 0.4, 1.5],
    back: () => (
      <g>
        <Base x1={44} x2={160} />
        <Ln a={[70, 186]} b={[70, 80]} w={6} />
        <Box x={70} y={84} w={10} h={5} r={2} c="eqdark" />
        <Ln a={[62, 159]} b={[62, 186]} w={5} />
        <Ln a={[146, 159]} b={[146, 186]} w={5} />
        <Box x={50} y={150} w={106} h={9} r={4.5} c="padfill" />
      </g>
    ),
    front: (j) => <Plate p={j.wrist} r={17} />,
    markers: () => ({ 1: [84, 78] }),
  },

  // ---------------------------------------------------------- costas
  'remada-apoio-peito': {
    view: 'side',
    kind: 'rep',
    a: { hip: [90, 141], torso: 172, arm: { ik: [147, 104], bulge: [0, 1] }, leg: SEATED_LEG },
    b: { hip: [90, 141], torso: 172, arm: { ik: [113, 112], bulge: [-1, 0.3] }, leg: SEATED_LEG },
    back: (_j, t) => (
      <g>
        <Base x1={60} x2={222} />
        <Stack x={196} top={40} lift={16 * t} />
        <Cable pts={[[207, 40], [152, 54]]} />
      </g>
    ),
    mid: () => (
      <g>
        <Seat x={68} w={44} post={90} />
        <Ln a={[128, 134]} b={[128, 186]} w={5} />
        <Pad a={[121, 96]} b={[123, 133]} w={11} />
        <Circ p={[96, 170]} r={3} c="movefill" />
      </g>
    ),
    front: (j) => (
      <g>
        <Lever a={[152, 54]} b={j.wrist} w={5} />
        <Pivot p={[152, 54]} />
        <Grip p={j.wrist} r={4.2} />
      </g>
    ),
    markers: () => ({ 1: [133, 106], 2: [96, 170] }),
  },
  'remada-sentada-polia': {
    view: 'side',
    kind: 'rep',
    a: { hip: [86, 162], torso: 168, neck: 165, arm: { ik: [140, 134], bulge: [0, 1] }, leg: { ik: [160, 171], bulge: [0, -1], foot: 150 } },
    b: { hip: [86, 162], torso: 184, neck: 182, arm: { ik: [105, 140], bulge: [-1, 0.2] }, leg: { ik: [160, 171], bulge: [0, -1], foot: 150 } },
    back: (_j, t) => (
      <g>
        <Base x1={36} x2={222} />
        <Stack x={196} top={60} lift={16 * t} />
        <Ln a={[52, 178]} b={[52, 186]} w={5} />
        <Ln a={[134, 178]} b={[134, 186]} w={5} />
        <Box x={40} y={170} w={104} h={8} r={4} c="padfill" />
        <Ln a={[172, 150]} b={[176, 186]} w={6} />
        <Pulley p={[180, 168]} />
        <Cable pts={[[180, 168], [207, 186]]} />
      </g>
    ),
    front: (j) => (
      <g>
        <Cable pts={[j.wrist, [180, 168]]} />
        <path d={`M${j.wrist[0] - 2} ${j.wrist[1] - 6} l9 6 l-9 6 z`} className="f-movefill" />
      </g>
    ),
  },
  'puxada-alta': {
    view: 'side',
    kind: 'rep',
    a: { hip: [98, 141], torso: 192, neck: 186, arm: { ik: [103, 50], bulge: [0.6, -0.2] }, leg: SEATED_LEG },
    b: { hip: [98, 141], torso: 192, neck: 186, arm: { ik: [105, 98], bulge: [-0.7, 1] }, leg: SEATED_LEG },
    back: (_j, t) => (
      <g>
        <Base x1={22} x2={170} />
        <Stack x={28} top={40} lift={16 * t} />
        <Ln a={[62, 186]} b={[62, 16]} w={7} />
        <Ln a={[60, 18]} b={[114, 18]} w={6} />
        <Pulley p={[105, 24]} />
        <Cable pts={[[39, 40], [62, 22], [105, 24]]} />
      </g>
    ),
    mid: () => (
      <g>
        <Seat x={76} w={46} post={98} />
        <Ln a={[150, 136]} b={[154, 186]} w={5} />
      </g>
    ),
    front: (j) => (
      <g>
        <Pad a={[124, 134]} b={[150, 134]} w={10} />
        <Cable pts={[[105, 24], j.wrist]} />
        <Box x={j.wrist[0] - 9} y={j.wrist[1] - 3} w={18} h={6} r={3} c="movefill" />
      </g>
    ),
    markers: () => ({ 1: [138, 124] }),
  },
  'remada-curvada-barra': {
    view: 'side',
    kind: 'rep',
    a: { hip: [96, 114], torso: 120, neck: 112, arm: { ik: [134, 142], bulge: [-0.5, 0] }, leg: { ik: [118, 185], bulge: [1, -0.2], foot: 90 } },
    b: { hip: [96, 114], torso: 120, neck: 112, arm: { ik: [116, 122], bulge: [-1, -0.6] }, leg: { ik: [118, 185], bulge: [1, -0.2], foot: 90 } },
    front: (j) => <Plate p={j.wrist} r={18} />,
  },
  'levantamento-terra': {
    view: 'side',
    kind: 'rep',
    a: { hip: [94, 140], torso: 110, neck: 100, arm: { ik: [130, 170], bulge: [-0.2, -1] }, leg: { ik: [122, 185], bulge: [1, -0.3], foot: 90 } },
    b: { hip: [118, 107], torso: 180, neck: 180, arm: { ik: [120, 116], bulge: [-0.2, -1] }, leg: { ik: [122, 185], bulge: [1, -0.3], foot: 90 } },
    tempo: [0.5, 1.3, 0.4, 1.6],
    front: (j) => <Plate p={j.wrist} r={20} />,
  },

  // ---------------------------------------------------------- ombros
  'elevacao-diagonal-sentada': {
    view: 'front',
    kind: 'rep',
    a: seatedFront({ armR: { ik: [109, 132], bulge: [1, 0.3] }, armL: { ik: [100, 143], bulge: [-1, 0] } }),
    b: seatedFront({ armR: { ik: [165, 58], bulge: [1, 0.3] }, armL: { ik: [100, 143], bulge: [-1, 0] } }),
    tempo: [0.4, 1.4, 0.3, 1.6],
    back: () => frontBench(true),
    markers: (_ja, jb) => ({ 1: add(jb.wrR, [8, -8]) }),
  },
  'desenvolvimento-maquina': {
    view: 'side',
    kind: 'rep',
    a: { hip: [96, 141], torso: 182, arm: { ik: [107, 88], bulge: [0.2, 1] }, leg: SEATED_LEG },
    b: { hip: [96, 141], torso: 182, arm: { ik: [104, 50], bulge: [0.5, 0] }, leg: SEATED_LEG },
    back: (_j, t) => (
      <g>
        <Base x1={20} x2={170} />
        <Stack x={22} top={40} lift={16 * t} />
        <Cable pts={[[33, 40], [56, 112]]} />
      </g>
    ),
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={16} />
          <Seat x={74} w={48} post={100} />
          <Circ p={[106, 170]} r={3} c="movefill" />
        </g>
      )
    },
    front: (j) => (
      <g>
        <Lever a={[58, 114]} b={j.wrist} w={5} />
        <Pivot p={[58, 114]} />
        <Grip p={j.wrist} r={4.4} />
      </g>
    ),
    markers: () => ({ 1: [106, 170] }),
  },
  'elevacao-lateral': {
    view: 'front',
    kind: 'rep',
    a: seatedFront({ armR: { ik: [147, 139], bulge: [1, 0] }, armL: { ik: [93, 139], bulge: [-1, 0] } }),
    b: seatedFront({ armR: { ik: [184, 101], bulge: [0.2, 1] }, armL: { ik: [56, 101], bulge: [-0.2, 1] } }),
    back: () => frontBench(false),
    front: (j) => (
      <g>
        <Dumbbell p={j.handR} r={6.5} />
        <Dumbbell p={j.handL} r={6.5} />
      </g>
    ),
  },

  // ---------------------------------------------------------- braços
  'triceps-maquina-apoio': {
    view: 'side',
    kind: 'rep',
    a: { hip: [92, 141], torso: 182, arm: { a: [78, 168] }, leg: SEATED_LEG },
    b: { hip: [92, 141], torso: 182, arm: { a: [78, 84] }, leg: SEATED_LEG },
    back: () => <Base x1={56} x2={170} />,
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={10} />
          <Seat x={70} w={46} post={96} />
          <Ln a={[122, 118]} b={[126, 186]} w={5} />
          <Circ p={[102, 170]} r={3} c="movefill" />
        </g>
      )
    },
    front: (j) => (
      <g>
        <Pad a={add(j.shoulder, [10, 13])} b={add(j.elbow, [4, 9])} w={8} />
        <Lever a={j.elbow} b={j.wrist} w={4} />
        <Pivot p={j.elbow} />
        <Grip p={j.wrist} r={4.2} />
      </g>
    ),
    markers: (ja) => ({ 1: [102, 170], 2: add(ja.elbow, [6, 14]) }),
  },
  'triceps-polia': {
    view: 'side',
    kind: 'rep',
    a: { hip: [112, 107], torso: 176, arm: { a: [6, 118] }, leg: { a: [3, 0, 90] }, legF: { a: [-6, -2, 90] } },
    b: { hip: [112, 107], torso: 176, arm: { a: [6, 6] }, leg: { a: [3, 0, 90] }, legF: { a: [-6, -2, 90] } },
    back: (_j, t) => (
      <g>
        <Ln a={[166, 186]} b={[166, 16]} w={7} />
        <Ln a={[148, 18]} b={[168, 18]} w={6} />
        <Pulley p={[150, 24]} />
        <Stack x={172} top={40} lift={16 * t} />
        <Cable pts={[[150, 24], [183, 40]]} />
      </g>
    ),
    front: (j) => (
      <g>
        <Cable pts={[[150, 24], j.wrist]} />
        <Box x={j.wrist[0] - 3} y={j.wrist[1] - 2} w={6} h={11} r={3} c="movefill" />
      </g>
    ),
  },
  'rosca-sentada-encosto': {
    view: 'side',
    kind: 'rep',
    a: { hip: [96, 141], torso: 188, arm: { a: [-4, -2] }, armF: { a: [-2, 2] }, leg: SEATED_LEG },
    b: { hip: [96, 141], torso: 188, arm: { a: [-4, 150] }, armF: { a: [-2, 2] }, leg: SEATED_LEG },
    back: () => <Base x1={60} x2={160} />,
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Dumbbell p={j.handF} r={5.5} />
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={16} />
          <Seat x={74} w={48} post={98} />
        </g>
      )
    },
    front: (j) => <Dumbbell p={j.hand} r={6.5} />,
  },
  'rosca-scott-maquina': {
    view: 'side',
    kind: 'rep',
    a: { hip: [92, 141], torso: 170, arm: { a: [52, 64] }, leg: SEATED_LEG },
    b: { hip: [92, 141], torso: 170, arm: { a: [52, 170] }, leg: SEATED_LEG },
    back: () => <Base x1={56} x2={176} />,
    mid: () => (
      <g>
        <Seat x={70} w={44} post={94} />
        <Ln a={[128, 128]} b={[140, 186]} w={5} />
        <Circ p={[100, 170]} r={3} c="movefill" />
      </g>
    ),
    front: (j) => {
      const d = norm(sub(j.elbow, j.shoulder))
      const back: Pt = [-d[1] * -7, d[0] * -7]
      return (
        <g>
          <Pad a={add(add(j.shoulder, d, 6), back)} b={add(add(j.elbow, d, 2), back)} w={9} />
          <Lever a={j.elbow} b={j.wrist} w={4} />
          <Pivot p={j.elbow} />
          <Grip p={j.wrist} r={4.2} />
        </g>
      )
    },
    markers: () => ({ 1: [100, 170] }),
  },

  // ---------------------------------------------------------- pernas
  'panturrilha-sentada-livre': {
    view: 'side',
    kind: 'rep',
    a: { hip: [98, 141], torso: 178, arm: restOnThigh(128), leg: { ik: [137.6, 184.4], bulge: [1, -1], foot: 90 } },
    b: { hip: [98, 141], torso: 178, arm: restOnThigh(129), leg: { ik: [139.1, 178.2], bulge: [1, -1], foot: 62 } },
    tempo: [0.4, 0.8, 0.6, 1.1],
    back: () => (
      <g>
        <Ln a={[80, 157]} b={[80, 188]} w={5} />
        <Ln a={[118, 157]} b={[118, 188]} w={5} />
        <Box x={72} y={149} w={52} h={8} r={4} c="padfill" />
      </g>
    ),
    markers: (ja) => ({ 1: add(ja.toe, [2, -8]) }),
  },
  'panturrilha-em-pe': {
    view: 'side',
    kind: 'rep',
    a: { hip: [122, 101.5], torso: 180, arm: { ik: [138, 54], bulge: [0, 1] }, leg: { ik: [123.6, 179], bulge: [1, 0], foot: 108 } },
    b: { hip: [123.5, 90.6], torso: 180, arm: { ik: [139.5, 43], bulge: [0, 1] }, leg: { ik: [125, 168.1], bulge: [1, 0], foot: 58 } },
    tempo: [0.4, 0.9, 0.6, 1.2],
    back: () => (
      <g>
        <Ln a={[98, 186]} b={[98, 26]} w={7} />
        <Base x1={86} x2={170} />
        <Box x={120} y={176} w={32} h={12} r={2} c="eq" />
        <Pivot p={[98, 32]} />
      </g>
    ),
    front: (j) => {
      const pad: Pt = add(j.shoulder, [0, -9])
      return (
        <g>
          <Lever a={[98, 32]} b={pad} w={4} />
          <Pad a={add(pad, [-10, 0])} b={add(pad, [12, 0])} w={9} />
          <Grip p={j.wrist} />
        </g>
      )
    },
  },
  'quadriceps-isometrico': {
    view: 'side',
    kind: 'hold',
    a: { hip: [86, 150], torso: 205, neck: 192, arm: { ik: [62, 156], bulge: [1, 0] }, leg: { a: [91, 97, 155] }, legF: { ik: [140, 154], bulge: [0, -1], foot: 90 } },
    b: { hip: [86, 150], torso: 205, neck: 192, arm: { ik: [62, 156], bulge: [1, 0] }, leg: { a: [91, 90, 172] }, legF: { ik: [140, 154], bulge: [0, -1], foot: 90 } },
    tempo: [0.6, 0.5, 3, 0.6],
    back: () => (
      <g>
        <Ln a={[48, 168]} b={[48, 188]} w={5} />
        <Ln a={[192, 168]} b={[192, 188]} w={5} />
        <Box x={34} y={158} w={170} h={10} r={5} c="padfill" />
      </g>
    ),
    mid: () => <Circ p={[126, 154]} r={5.5} c="roll" />,
    markers: () => ({ 1: [126, 168] }),
  },
  'flexora-sentada': {
    view: 'side',
    kind: 'rep',
    a: { hip: [92, 141], torso: 190, arm: { ik: [116, 132], bulge: [0, 1] }, leg: { a: [84, 86, 150] } },
    b: { hip: [92, 141], torso: 190, arm: { ik: [116, 132], bulge: [0, 1] }, leg: { a: [84, 12, 80] } },
    back: () => <Base x1={56} x2={190} />,
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={12} />
          <Seat x={70} w={52} post={96} />
          <Ln a={[134, 150]} b={[138, 186]} w={5} />
        </g>
      )
    },
    front: (j) => {
      const sd = norm(sub(j.ankle, j.knee))
      const roll = add(add(j.ankle, sd, -5), [-sd[1], sd[0]], 8)
      return (
        <g>
          <Pad a={[110, 133]} b={[136, 135]} w={9} />
          <Lever a={j.knee} b={roll} w={4} />
          <Pivot p={j.knee} />
          <Circ p={roll} r={6} c="roll" />
        </g>
      )
    },
    markers: (ja) => {
      const sd = norm(sub(ja.ankle, ja.knee))
      return { 1: add(ja.knee, [0, 12]), 2: add(add(ja.ankle, sd, -5), [-sd[1] * 20, sd[0] * 20]) }
    },
  },
  'flexora-deitada': {
    view: 'side',
    kind: 'rep',
    a: { hip: [112, 145], torso: -90, neck: -102, prone: true, arm: { ik: [62, 164], bulge: [-1, 0] }, leg: { a: [90, 93, 3] } },
    b: { hip: [112, 145], torso: -90, neck: -102, prone: true, arm: { ik: [62, 164], bulge: [-1, 0] }, leg: { a: [90, 205, 115] } },
    back: () => (
      <g>
        <Base x1={36} x2={196} />
        <Ln a={[50, 161]} b={[50, 186]} w={5} />
        <Ln a={[146, 161]} b={[146, 186]} w={5} />
        <Box x={34} y={152} w={124} h={9} r={4.5} c="padfill" />
        <Ln a={[60, 161]} b={[62, 170]} w={4} />
      </g>
    ),
    front: (j) => {
      const sd = norm(sub(j.ankle, j.knee))
      const roll = add(add(j.ankle, sd, -5), [sd[1], -sd[0]], 8)
      return (
        <g>
          <Lever a={j.knee} b={roll} w={4} />
          <Pivot p={j.knee} />
          <Circ p={roll} r={6} c="roll" />
        </g>
      )
    },
  },
  'cadeira-extensora': {
    view: 'side',
    kind: 'rep',
    a: { hip: [92, 141], torso: 188, arm: { ik: [104, 152], bulge: [0, 1] }, leg: { a: [84, 6, 92] } },
    b: { hip: [92, 141], torso: 188, arm: { ik: [104, 152], bulge: [0, 1] }, leg: { a: [84, 78, 160] } },
    back: () => <Base x1={56} x2={180} />,
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={12} />
          <Seat x={70} w={56} post={98} />
          <Grip p={[104, 152]} />
        </g>
      )
    },
    front: (j) => {
      const sd = norm(sub(j.ankle, j.knee))
      const roll = add(add(j.ankle, sd, -5), [sd[1], -sd[0]], 8)
      return (
        <g>
          <Lever a={j.knee} b={roll} w={4} />
          <Pivot p={j.knee} />
          <Circ p={roll} r={6} c="roll" />
        </g>
      )
    },
    markers: (ja) => {
      const sd = norm(sub(ja.ankle, ja.knee))
      return { 1: add(ja.knee, [2, -13]), 2: add(add(ja.ankle, sd, -5), [sd[1] * 21, -sd[0] * 21]) }
    },
  },
  'leg-press-45': {
    view: 'side',
    kind: 'rep',
    a: { hip: [100, 152], torso: 235, neck: 222, arm: { ik: [108, 160], bulge: [-0.3, 1] }, leg: { ik: [128, 117], bulge: [-0.7, -0.7], foot: 225 } },
    b: { hip: [100, 152], torso: 235, neck: 222, arm: { ik: [108, 160], bulge: [-0.3, 1] }, leg: { ik: [147.8, 97.2], bulge: [-0.7, -0.7], foot: 225 } },
    back: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Base x1={40} x2={206} />
          <Ln a={[112, 178]} b={[204, 86]} w={6} />
          <Ln a={[204, 86]} b={[206, 186]} w={5} />
          <Ln a={[88, 166]} b={[84, 186]} w={5} />
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} back={13} extra={14} />
          <Box x={86} y={157} w={34} h={8} r={4} c="padfill" rot={[-10, 103, 161]} />
        </g>
      )
    },
    front: (j) => {
      const u: Pt = [0.7071, -0.7071]
      const v: Pt = [0.7071, 0.7071]
      const fc = add(j.ankle, sub(j.toe, j.ankle), 0.55)
      const c = add(fc, u, 5)
      return (
        <g>
          <Ln a={add(c, v, -22)} b={add(c, v, 18)} w={6} c="move" />
          <Ln a={add(c, u, 3)} b={add(add(c, u, 3), u, 24)} w={8} />
        </g>
      )
    },
    markers: (ja) => ({ 1: [66, 144], 2: add(add(ja.ankle, sub(ja.toe, ja.ankle), 0.55), [16, 4]) }),
  },
  'cadeira-abdutora': {
    view: 'front',
    kind: 'rep',
    a: seatedFront({ kneeR: [129, 152], kneeL: [111, 152], ankleR: [129, 185], ankleL: [111, 185] }),
    b: seatedFront({ kneeR: [154, 149], kneeL: [86, 149], ankleR: [147, 185], ankleL: [93, 185] }),
    back: () => frontBench(true),
    front: (j) => (
      <g>
        <Box x={j.knR[0] + 6} y={j.knR[1] - 14} w={7} h={30} r={3.5} c="movefill" />
        <Box x={j.knL[0] - 13} y={j.knL[1] - 14} w={7} h={30} r={3.5} c="movefill" />
      </g>
    ),
  },
  'cadeira-adutora': {
    view: 'front',
    kind: 'rep',
    a: seatedFront({ kneeR: [156, 149], kneeL: [84, 149], ankleR: [148, 185], ankleL: [92, 185] }),
    b: seatedFront({ kneeR: [131, 152], kneeL: [109, 152], ankleR: [130, 185], ankleL: [110, 185] }),
    back: () => frontBench(true),
    front: (j) => (
      <g>
        <Box x={j.knR[0] - 13} y={j.knR[1] - 14} w={6} h={30} r={3} c="movefill" />
        <Box x={j.knL[0] + 7} y={j.knL[1] - 14} w={6} h={30} r={3} c="movefill" />
      </g>
    ),
  },
  'agachamento-livre': {
    view: 'side',
    kind: 'rep',
    a: squatPose([98, 140], 140, [124, 185]),
    b: squatPose([118, 107], 178, [124, 185]),
    tempo: [0.4, 1.2, 0.4, 1.6],
    back: () => (
      <g>
        <Ln a={[76, 186]} b={[76, 40]} w={6} />
        <Base x1={64} x2={96} />
      </g>
    ),
    front: (j) => {
      const { d, n } = tn(j)
      return <Plate p={add(add(j.shoulder, n, -6), d, -1)} r={13} />
    },
  },
  afundo: {
    view: 'side',
    kind: 'rep',
    a: { hip: [116, 140], torso: 180, arm: { a: [4, 4] }, leg: { ik: [154, 185], bulge: [1, -0.3], foot: 90 }, legF: { ik: [84.7, 182.5], bulge: [0.3, 1], foot: 60 } },
    b: { hip: [118, 110], torso: 180, arm: { a: [4, 4] }, leg: { ik: [154, 185], bulge: [1, -0.3], foot: 90 }, legF: { ik: [84.7, 182.5], bulge: [0.3, 1], foot: 60 } },
    front: (j) => <Dumbbell p={j.hand} r={6.5} />,
  },
  'elevacao-pelvica': {
    view: 'side',
    kind: 'rep',
    a: { hip: [112, 176], torso: -90, neck: -90, arm: { ik: [120, 185], bulge: [0, -1] }, leg: { ik: [146, 183], bulge: [0, -1], foot: 90 } },
    b: { hip: [108.9, 160.1], torso: -67.7, neck: -90, arm: { ik: [120, 185], bulge: [0, -1] }, leg: { ik: [146, 183], bulge: [0, -1], foot: 90 } },
    tempo: [0.4, 1.0, 0.8, 1.3],
    back: () => <Mat />,
  },
  'gluteo-isometrico-apoiado': {
    view: 'side',
    kind: 'hold',
    a: { hip: [112, 176], torso: -90, neck: -90, arm: { ik: [120, 185], bulge: [0, -1] }, leg: { ik: [150, 180], bulge: [0, -1], foot: 90 } },
    b: { hip: [112, 175.2], torso: -88.9, neck: -90, arm: { ik: [120, 185], bulge: [0, -1] }, leg: { ik: [150, 180], bulge: [0, -1], foot: 90 } },
    tempo: [0.6, 0.6, 3, 0.6],
    back: () => <Mat />,
  },

  // ---------------------------------------------------------- tronco
  'ativacao-abdominal': {
    view: 'side',
    kind: 'hold',
    a: { hip: [112, 176], torso: -90, neck: -90, arm: { ik: [120, 185], bulge: [0, -1] }, leg: { ik: [150, 180], bulge: [0, -1], foot: 90 } },
    b: { hip: [112, 176.5], torso: -88, neck: -90, arm: { ik: [120, 185], bulge: [0, -1] }, leg: { ik: [150, 180], bulge: [0, -1], foot: 90 } },
    tempo: [0.8, 0.8, 3, 0.8],
    back: () => <Mat />,
  },
  'prancha-frontal': {
    view: 'side',
    kind: 'hold',
    a: { hip: [113.5, 156.5], torso: -98.9, neck: -94, prone: true, arm: { a: [0, -90] }, leg: { a: [81.1, 81.1, 15] } },
    b: { hip: [113.5, 155], torso: -97.5, neck: -94, prone: true, arm: { a: [1, -90] }, leg: { a: [81.6, 81.6, 15] } },
    tempo: [0.8, 0.8, 3, 0.8],
    back: () => <Mat />,
  },
  perdigueiro: {
    view: 'side',
    kind: 'rep',
    a: {
      hip: [104, 138],
      torso: 102.2,
      neck: 96,
      prone: true,
      arm: { ik: [146, 180], bulge: [0.2, 0] },
      armF: { ik: [146, 180], bulge: [0.2, 0] },
      leg: { a: [2, -90, -95] },
      legF: { a: [2, -90, -95] },
    },
    b: {
      hip: [104, 138],
      torso: 102.2,
      neck: 96,
      prone: true,
      arm: { a: [95, 95] },
      armF: { ik: [146, 180], bulge: [0.2, 0] },
      leg: { a: [2, -90, -95] },
      legF: { a: [-92, -92, -95] },
    },
    tempo: [0.5, 1.2, 1.2, 1.2],
    back: () => <Mat />,
  },
  'dead-bug': {
    view: 'side',
    kind: 'rep',
    a: { hip: [118, 174], torso: -90, neck: -90, arm: { a: [180, 180] }, leg: { a: [180, 90, 150] } },
    b: {
      hip: [118, 174],
      torso: -90,
      neck: -90,
      arm: { a: [-96, -96] },
      armF: { a: [180, 180] },
      leg: { a: [180, 90, 150] },
      legF: { a: [94, 94, 120] },
    },
    tempo: [0.5, 1.3, 0.6, 1.3],
    back: () => <Mat />,
  },
  'rotacao-tronco-polia': {
    view: 'front',
    kind: 'rep',
    a: {
      pelvis: [120, 107],
      shoulderHalf: 12,
      shift: 7,
      armR: { ik: [168, 92], bulge: [0, 1] },
      armL: { ik: [162, 96], bulge: [0, 1] },
      kneeR: [131, 146],
      kneeL: [109, 146],
      ankleR: [134, 185],
      ankleL: [106, 185],
    },
    b: {
      pelvis: [120, 107],
      shoulderHalf: 12,
      shift: -7,
      armR: { ik: [84, 96], bulge: [0, 1] },
      armL: { ik: [78, 94], bulge: [0, 1] },
      kneeR: [131, 146],
      kneeL: [109, 146],
      ankleR: [134, 185],
      ankleL: [106, 185],
    },
    back: (_j, t) => (
      <g>
        <Ln a={[226, 186]} b={[226, 20]} w={7} />
        <Stack x={196} top={40} lift={12 * t} />
        <Pulley p={[220, 92]} />
      </g>
    ),
    front: (j) => (
      <g>
        <Cable pts={[[220, 92], mid2(j.wrR, j.wrL)]} />
        <Grip p={mid2(j.wrR, j.wrL)} r={4.5} />
      </g>
    ),
  },
  'abdominal-maquina': {
    view: 'side',
    kind: 'rep',
    a: { hip: [94, 141], torso: 186, arm: { ik: torsoRelative([94, 141], 186, -2, 13), bulge: [0, 1] }, leg: { a: [82, 14, 92] } },
    b: { hip: [94, 141], torso: 150, neck: 140, arm: { ik: torsoRelative([94, 141], 150, -2, 13), bulge: [0, 1] }, leg: { a: [82, 14, 92] } },
    back: () => <Base x1={50} x2={170} />,
    mid: (j) => {
      const { n } = tn(j)
      return (
        <g>
          <Backrest hip={j.hip} shoulder={j.shoulder} n={n} extra={6} w={10} />
          <Seat x={72} w={46} post={94} />
          <Ln a={[146, 176]} b={[150, 186]} w={5} />
          <Circ p={[146, 176]} r={5} c="roll" />
        </g>
      )
    },
    front: (j) => (
      <g>
        <Lever a={[78, 44]} b={j.wrist} w={4} />
        <Pivot p={[78, 44]} />
        <Grip p={j.wrist} r={4.2} />
      </g>
    ),
  },

  // ---------------------------------------------------------- genérico (exercício personalizado)
  generic: {
    view: 'side',
    kind: 'rep',
    a: { hip: [116, 107], torso: 180, arm: { a: [4, 10] }, leg: { a: [2, 0, 90] }, legF: { a: [-3, -1, 90] } },
    b: { hip: [116, 107], torso: 180, arm: { a: [4, 150] }, leg: { a: [2, 0, 90] }, legF: { a: [-3, -1, 90] } },
    front: (j) => <Dumbbell p={j.hand} r={6} />,
  },
}

function mid2(a: Pt, b: Pt): Pt {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

/** Distância útil para testes de geometria (não usada na renderização). */
export const _dist = (a: Pt, b: Pt) => len(sub(a, b))
