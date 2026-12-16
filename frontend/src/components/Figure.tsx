import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { FIGURES, tn, type FigureDef } from '../figures/defs'
import {
  G,
  H,
  W,
  add,
  f,
  frontOf,
  isFront,
  lerpPose,
  lerpPt,
  mid,
  norm,
  repProgress,
  solveFront,
  solveSide,
  sub,
  torsoPath,
  type FrontPose,
  type J,
  type Pose,
  type Pt,
  type SidePose,
} from '../figures/rig'
import { prefersReducedMotion } from '../lib/device'

export type FigureMode = 'animate' | 'static' | 'start' | 'end' | 'compare'

interface Props {
  figure: string
  muscles?: string[]
  mode?: FigureMode
  markers?: boolean
  className?: string
  label?: string
  tone?: 'light' | 'dark'
  speed?: number
  /** Enquadra mais perto (miniaturas). */
  crop?: boolean
}

function poseAt(def: FigureDef, t: number, phi: number): Pose {
  if (def.kind === 'cycle' && def.cycle) return def.cycle(phi)
  return lerpPose(def.a!, def.b ?? def.a!, t)
}

function solve(p: Pose): J {
  return isFront(p) ? solveFront(p) : solveSide(p)
}

// ------------------------------------------------------------------ corpo

function Seg({ a, b, w, cls }: { a: Pt; b: Pt; w: number; cls: string }) {
  return <line x1={f(a[0])} y1={f(a[1])} x2={f(b[0])} y2={f(b[1])} strokeWidth={w} className={cls} />
}

function SideLeg({ j, far }: { j: J; far?: boolean }) {
  const s = far ? 'F' : ''
  const cls = far ? 'b-far' : 'b-near'
  return (
    <g>
      <Seg a={j.hip} b={j[`knee${s}`]} w={13.5} cls={cls} />
      <Seg a={j[`knee${s}`]} b={j[`ankle${s}`]} w={10.5} cls={cls} />
      <Seg a={j[`heel${s}`]} b={j[`toe${s}`]} w={6.5} cls={cls} />
    </g>
  )
}

function SideArm({ j, far }: { j: J; far?: boolean }) {
  const s = far ? 'F' : ''
  const cls = far ? 'b-far' : 'b-near'
  return (
    <g>
      <Seg a={j.shoulder} b={j[`elbow${s}`]} w={9.5} cls={cls} />
      <Seg a={j[`elbow${s}`]} b={j[`wrist${s}`]} w={8} cls={cls} />
      <circle cx={f(j[`hand${s}`][0])} cy={f(j[`hand${s}`][1])} r={4.4} className={far ? 'b-far-fill' : 'b-near-fill'} />
    </g>
  )
}

function SideBody({ j, prone, def, t }: { j: J; prone?: boolean; def: FigureDef; t: number }) {
  const d = norm(sub(j.neck, j.hip))
  const torsoAngle = (Math.atan2(d[0], d[1]) * 180) / Math.PI
  return (
    <>
      <SideLeg j={j} far />
      <SideArm j={j} far />
      {def.mid?.(j, t)}
      <path d={torsoPath(j.hip, torsoAngle, prone)} className="b-torso" />
      <Seg a={j.neck} b={mid(j.neck, j.head, 0.55)} w={7} cls="b-near" />
      <circle cx={f(j.head[0])} cy={f(j.head[1])} r={9.6} className="b-head" />
      <SideLeg j={j} />
      <SideArm j={j} />
    </>
  )
}

function FrontBody({ j, def, t }: { j: J; def: FigureDef; t: number }) {
  const torso = [
    add(j.hipL, [-3, 4]),
    add(j.hipR, [3, 4]),
    add(j.shR, [3, -2]),
    add(j.neck, [6, -1]),
    add(j.neck, [-6, -1]),
    add(j.shL, [-3, -2]),
  ]
  return (
    <>
      {(['L', 'R'] as const).map((s) => (
        <g key={s} className={s === 'L' ? 'is-left' : ''}>
          <Seg a={j[`hip${s}`]} b={j[`kn${s}`]} w={14} cls={s === 'L' ? 'b-mid' : 'b-near'} />
          <Seg a={j[`kn${s}`]} b={j[`an${s}`]} w={10.5} cls={s === 'L' ? 'b-mid' : 'b-near'} />
          <Seg a={j[`an${s}`]} b={add(j[`an${s}`], [s === 'L' ? -4 : 4, 4])} w={8} cls={s === 'L' ? 'b-mid' : 'b-near'} />
        </g>
      ))}
      <polygon points={torso.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')} className="b-torso" strokeLinejoin="round" strokeWidth={6} />
      <Seg a={j.neck} b={add(j.head, [0, 5])} w={8} cls="b-near" />
      <circle cx={f(j.head[0])} cy={f(j.head[1])} r={9.6} className="b-head" />
      {def.mid?.(j, t)}
      {(['L', 'R'] as const).map((s) => (
        <g key={s}>
          <Seg a={j[`sh${s}`]} b={j[`el${s}`]} w={9.5} cls={s === 'L' ? 'b-mid' : 'b-near'} />
          <Seg a={j[`el${s}`]} b={j[`wr${s}`]} w={8} cls={s === 'L' ? 'b-mid' : 'b-near'} />
          <circle cx={f(j[`hand${s}`][0])} cy={f(j[`hand${s}`][1])} r={4.4} className={s === 'L' ? 'b-mid-fill' : 'b-near-fill'} />
        </g>
      ))}
    </>
  )
}

// ------------------------------------------------------------------ músculos

function partial(a: Pt, b: Pt, k1: number, k2: number, off: Pt, k: number): [Pt, Pt] {
  return [add(lerpPt(a, b, k1), off, k), add(lerpPt(a, b, k2), off, k)]
}

function glowSegments(j: J, front: boolean, muscles: string[], prone?: boolean): { a: Pt; b: Pt; w: number }[] {
  const out: { a: Pt; b: Pt; w: number }[] = []
  const push = (p: [Pt, Pt], w: number) => out.push({ a: p[0], b: p[1], w })
  if (front) {
    for (const m of muscles) {
      if (m === 'peito') {
        push([add(j.shL, [5, 7]), add(j.neck, [-2, 14])], 8)
        push([add(j.shR, [-5, 7]), add(j.neck, [2, 14])], 8)
      } else if (m === 'abdomen') push([add(j.neck, [0, 22]), add(j.pelvis, [0, -6])], 10)
      else if (m === 'ombro') {
        push([j.shL, add(j.shL, [0.1, 0])], 12)
        push([j.shR, add(j.shR, [0.1, 0])], 12)
      } else if (m === 'gluteo') {
        push([add(j.hipL, [-6, -2]), add(j.hipL, [-6, 3])], 10)
        push([add(j.hipR, [6, -2]), add(j.hipR, [6, 3])], 10)
      } else if (m === 'adutores') {
        push(partial(j.hipL, j.knL, 0.2, 0.9, [1, 0], 4), 7)
        push(partial(j.hipR, j.knR, 0.2, 0.9, [-1, 0], 4), 7)
      } else if (m === 'quadriceps') {
        push(partial(j.hipL, j.knL, 0.15, 0.85, [0, 0], 0), 9)
        push(partial(j.hipR, j.knR, 0.15, 0.85, [0, 0], 0), 9)
      } else if (m === 'dorsal') {
        push([add(j.shL, [3, 8]), add(j.hipL, [2, -14])], 7)
        push([add(j.shR, [-3, 8]), add(j.hipR, [-2, -14])], 7)
      } else if (m === 'biceps' || m === 'triceps') {
        push(partial(j.shL, j.elL, 0.2, 0.85, [0, 0], 0), 6)
        push(partial(j.shR, j.elR, 0.2, 0.85, [0, 0], 0), 6)
      }
    }
    return out
  }
  const { d, n: n0 } = tn(j)
  const n: Pt = prone ? [-n0[0], -n0[1]] : n0
  const T = 48
  const along = (k: number, off: number): Pt => add(add(j.hip, d, k * T), n, off)
  const limbFront = (a: Pt, b: Pt): Pt => {
    const fr = frontOf(a, b)
    return prone ? [-fr[0], -fr[1]] : fr
  }
  for (const m of muscles) {
    switch (m) {
      case 'peito':
        push([along(0.62, 9), along(0.86, 7)], 9)
        break
      case 'abdomen':
        push([along(0.08, 7.5), along(0.5, 8.5)], 8)
        break
      case 'dorsal':
        push([along(0.45, -8.5), along(0.86, -7.5)], 9)
        break
      case 'lombar':
        push([along(0.04, -9.5), along(0.38, -8.5)], 8)
        break
      case 'ombro':
        push([j.shoulder, add(j.shoulder, d, 0.5)], 13)
        break
      case 'gluteo':
        push([along(-0.1, -8.5), along(0.06, -9.5)], 11)
        break
      case 'biceps':
        push(partial(j.shoulder, j.elbow, 0.22, 0.85, limbFront(j.shoulder, j.elbow), 2.6), 5.5)
        break
      case 'triceps':
        push(partial(j.shoulder, j.elbow, 0.2, 0.85, limbFront(j.shoulder, j.elbow), -2.6), 5.5)
        break
      case 'antebraco':
        push(partial(j.elbow, j.wrist, 0.12, 0.7, [0, 0], 0), 5)
        break
      case 'quadriceps':
        push(partial(j.hip, j.knee, 0.18, 0.88, limbFront(j.hip, j.knee), 3.4), 8)
        break
      case 'posterior':
        push(partial(j.hip, j.knee, 0.2, 0.88, limbFront(j.hip, j.knee), -3.4), 8)
        break
      case 'panturrilha':
        push(partial(j.knee, j.ankle, 0.12, 0.55, limbFront(j.knee, j.ankle), -2.4), 7)
        break
      case 'adutores':
        push(partial(j.hip, j.knee, 0.2, 0.8, [0, 0], 0), 7)
        break
    }
  }
  return out
}

// ------------------------------------------------------------------ cena

function Scene({
  def,
  t,
  phi,
  muscles,
  glow,
  glowId,
  ghost,
}: {
  def: FigureDef
  t: number
  phi: number
  muscles: string[]
  glow: number
  glowId: string
  ghost?: boolean
}) {
  const pose = poseAt(def, t, phi)
  const j = solve(pose)
  const front = isFront(pose)
  const prone = !front && (pose as SidePose).prone
  const segs = glow > 0 ? glowSegments(j, front, muscles, prone) : []
  const layerT = def.kind === 'cycle' ? phi : t
  return (
    <g className={ghost ? 'fig-ghost' : undefined}>
      {!ghost && def.back?.(j, layerT)}
      {front ? <FrontBody j={j} def={def} t={layerT} /> : <SideBody j={j} prone={prone} def={def} t={layerT} />}
      {segs.length > 0 && (
        <g className="b-glow" opacity={glow} filter={`url(#${glowId})`}>
          {segs.map((s, i) => (
            <line key={i} x1={f(s.a[0])} y1={f(s.a[1])} x2={f(s.b[0])} y2={f(s.b[1])} strokeWidth={s.w} />
          ))}
        </g>
      )}
      {!ghost && def.front?.(j, layerT)}
    </g>
  )
}

function Markers({ def }: { def: FigureDef }) {
  if (!def.markers) return null
  const a = solve(poseAt(def, 0, 0.6))
  const b = solve(poseAt(def, 1, 0.6))
  const pts = def.markers(a, b)
  return (
    <g className="fig-markers" aria-hidden>
      {Object.entries(pts).map(([n, p]) => (
        <g key={n} transform={`translate(${f(p[0])} ${f(p[1])})`}>
          <circle r={8.5} className="mk-bg" />
          <text y={3.6} textAnchor="middle" className="mk-text">
            {n}
          </text>
        </g>
      ))}
    </g>
  )
}

// ------------------------------------------------------------------ componente

export const ExerciseFigure = memo(function ExerciseFigure({
  figure,
  muscles = [],
  mode = 'animate',
  markers,
  className = '',
  label,
  tone = 'light',
  speed = 1,
  crop,
}: Props) {
  const def = FIGURES[figure] ?? FIGURES.generic
  const glowId = `glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const ref = useRef<SVGSVGElement>(null)
  const reduced = useMemo(() => prefersReducedMotion(), [])
  const effectiveMode: FigureMode = mode === 'animate' && reduced ? 'compare' : mode
  const [clock, setClock] = useState(0)
  const visible = useRef(true)

  useEffect(() => {
    if (effectiveMode !== 'animate') return
    const el = ref.current
    let io: IntersectionObserver | null = null
    if (el && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(([e]) => {
        visible.current = e.isIntersecting
      })
      io.observe(el)
    }
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (visible.current && document.visibilityState === 'visible') {
        acc += dt * speed
        setClock(acc)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io?.disconnect()
    }
  }, [effectiveMode, speed])

  let t = 0.62
  let phi = 0.9
  let glow = 0.5
  if (effectiveMode === 'animate') {
    if (def.kind === 'cycle') {
      phi = (clock / (def.period ?? 1.2)) * Math.PI * 2
      glow = 0.45 + 0.25 * Math.sin(phi * 2)
    } else {
      const tempo = def.tempo ?? (def.kind === 'hold' ? [0.6, 0.6, 3, 0.6] : [0.45, 1.1, 0.35, 1.5])
      const r = repProgress(clock, tempo)
      t = r.t
      glow = def.kind === 'hold' ? 0.25 + 0.6 * r.t * (r.phase === 'top' ? 0.85 + 0.15 * Math.sin(clock * 6) : 1) : 0.2 + 0.7 * r.t
    }
  } else if (effectiveMode === 'start') {
    t = 0
    phi = 0
    glow = 0.25
  } else if (effectiveMode === 'end' || effectiveMode === 'compare') {
    t = 1
    phi = Math.PI * 0.75
    glow = 0.85
  }

  let extra: ReactNode = null
  if (effectiveMode === 'compare' && def.kind !== 'cycle') {
    extra = <Scene def={def} t={0} phi={0} muscles={muscles} glow={0} glowId={glowId} ghost />
  }

  return (
    <svg
      ref={ref}
      viewBox={crop ? `14 16 ${W - 24} ${H - 12}` : `0 0 ${W} ${H}`}
      className={`fig fig-${tone} ${className}`}
      role="img"
      aria-label={label ?? 'Demonstração do exercício'}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      {def.ground !== false && <line x1={8} y1={G} x2={W - 8} y2={G} className="f-ground" />}
      {extra}
      <Scene def={def} t={t} phi={phi} muscles={muscles} glow={glow} glowId={glowId} />
      {markers && <Markers def={def} />}
    </svg>
  )
})

export const hasFigure = (id: string) => id in FIGURES

export type { FrontPose, SidePose }
