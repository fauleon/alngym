import type { Pt } from './rig'
import { add, f, norm, sub } from './rig'

// Primitivas de aparelhos. Cores vêm de variáveis CSS (tema claro, escuro e tela de treino).

export function Ln({ a, b, w = 5, c = 'frame', o }: { a: Pt; b: Pt; w?: number; c?: string; o?: number }) {
  return <line x1={f(a[0])} y1={f(a[1])} x2={f(b[0])} y2={f(b[1])} className={`f-${c}`} strokeWidth={w} opacity={o} />
}

export function PolyLn({ pts, w = 5, c = 'frame' }: { pts: Pt[]; w?: number; c?: string }) {
  return <polyline points={pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')} className={`f-${c}`} strokeWidth={w} fill="none" strokeLinejoin="round" />
}

export function Box({ x, y, w, h, r = 3, c = 'eq', rot }: { x: number; y: number; w: number; h: number; r?: number; c?: string; rot?: [number, number, number] }) {
  return (
    <rect
      x={f(x)}
      y={f(y)}
      width={f(w)}
      height={f(h)}
      rx={r}
      className={`f-${c}`}
      transform={rot ? `rotate(${f(rot[0])} ${f(rot[1])} ${f(rot[2])})` : undefined}
    />
  )
}

export function Circ({ p, r, c = 'eq' }: { p: Pt; r: number; c?: string }) {
  return <circle cx={f(p[0])} cy={f(p[1])} r={r} className={`f-${c}`} />
}

/** Anilha vista de lado (barra perpendicular à câmera). */
export function Plate({ p, r = 18 }: { p: Pt; r?: number }) {
  return (
    <g>
      <circle cx={f(p[0])} cy={f(p[1])} r={r} className="f-plate" />
      <circle cx={f(p[0])} cy={f(p[1])} r={r * 0.62} className="f-plate-ring" />
      <circle cx={f(p[0])} cy={f(p[1])} r={2.6} className="f-bar" />
    </g>
  )
}

/** Halter visto de lado/frente. */
export function Dumbbell({ p, r = 6 }: { p: Pt; r?: number }) {
  return (
    <g>
      <circle cx={f(p[0])} cy={f(p[1])} r={r} className="f-plate" />
      <circle cx={f(p[0])} cy={f(p[1])} r={1.8} className="f-bar" />
    </g>
  )
}

/** Almofada (estofado) entre dois pontos. */
export function Pad({ a, b, w = 11 }: { a: Pt; b: Pt; w?: number }) {
  return <Ln a={a} b={b} w={w} c="pad" />
}

/** Peça móvel do aparelho (alavanca, cabo de pegada). */
export function Lever({ a, b, w = 4.5 }: { a: Pt; b: Pt; w?: number }) {
  return <Ln a={a} b={b} w={w} c="move" />
}

export function Grip({ p, r = 3.8 }: { p: Pt; r?: number }) {
  return <Circ p={p} r={r} c="movefill" />
}

export function Pivot({ p }: { p: Pt }) {
  return (
    <g>
      <circle cx={f(p[0])} cy={f(p[1])} r={4.2} className="f-pivot" />
      <circle cx={f(p[0])} cy={f(p[1])} r={1.4} className="f-bar" />
    </g>
  )
}

export function Pulley({ p }: { p: Pt }) {
  return <circle cx={f(p[0])} cy={f(p[1])} r={4.2} className="f-pulley" />
}

export function Cable({ pts }: { pts: Pt[] }) {
  return <polyline points={pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')} className="f-cable" fill="none" />
}

/** Torre de anilhas. `lift` sobe as placas selecionadas. */
export function Stack({ x, top, bottom = 186, lift = 0 }: { x: number; top: number; bottom?: number; lift?: number }) {
  const plates = 9
  const h = 5.2
  const sel = 3
  return (
    <g>
      <Ln a={[x, top]} b={[x, bottom]} w={3} />
      <Ln a={[x + 22, top]} b={[x + 22, bottom]} w={3} />
      <Ln a={[x - 2, top]} b={[x + 24, top]} w={4} />
      <Ln a={[x + 11, top + 4]} b={[x + 11, bottom - plates * h - lift]} w={1.6} c="cable" />
      {Array.from({ length: plates }, (_, i) => {
        const y = bottom - (i + 1) * h - (i >= plates - sel ? lift : 0)
        return <rect key={i} x={x + 2.5} y={f(y)} width={17} height={h - 0.8} rx={1.2} className={i >= plates - sel ? 'f-stack-on' : 'f-stack'} />
      })}
    </g>
  )
}

/** Banco/assento com coluna e base. */
export function Seat({ x, w, y = 149, post, h = 8 }: { x: number; w: number; y?: number; post?: number; h?: number }) {
  const px = post ?? x + w / 2
  return (
    <g>
      <Ln a={[px, y + h]} b={[px, 186]} w={5} />
      <Box x={x} y={y} w={w} h={h} r={4} c="padfill" />
    </g>
  )
}

export function Base({ x1, x2, y = 187 }: { x1: number; x2: number; y?: number }) {
  return <Ln a={[x1, y]} b={[x2, y]} w={5} />
}

export function Mat({ x1 = 26, x2 = 214, y = 184 }: { x1?: number; x2?: number; y?: number }) {
  return <Box x={x1} y={y} w={x2 - x1} h={6} r={3} c="mat" />
}

/** Encosto paralelo ao tronco, deslocado para trás. */
export function Backrest({ hip, shoulder, n, back = 13, w = 11, extra = 8 }: { hip: Pt; shoulder: Pt; n: Pt; back?: number; w?: number; extra?: number }) {
  const d = norm(sub(shoulder, hip))
  const a = add(add(hip, n, -back), d, -2)
  const b = add(add(shoulder, n, -back), d, extra)
  return <Pad a={a} b={b} w={w} />
}
