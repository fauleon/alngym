import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

// Gráficos leves em SVG. Regras: um eixo só, linhas de 2 px, barras finas com ponta arredondada,
// grade em linha fina sólida, rótulos seletivos, legenda a partir de 2 séries, dica ao tocar
// e tabela equivalente sempre disponível. Falta de dado aparece como lacuna, nunca como zero.

export interface SeriesPoint {
  x: string
  y: number | null
}

export interface LineSeries {
  id: string
  name: string
  /** posição fixa na paleta categórica (1, 2 ou 3) — a cor segue a série, não a ordem na tela */
  slot: 1 | 2 | 3
  points: SeriesPoint[]
}

function useWidth<T extends HTMLElement>(fallback = 340) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth || fallback)
    if (!('ResizeObserver' in window)) return
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || fallback))
    ro.observe(el)
    return () => ro.disconnect()
  }, [fallback])
  return [ref, w] as const
}

function niceMax(v: number): number {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return step * p
}

function ticks(min: number, max: number, count = 4): number[] {
  const span = max - min
  const raw = span / count
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)))
  const n = raw / p
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(6)))
  return out
}

const fmt = (v: number, digits = 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: digits })

// ------------------------------------------------------------------ dica (tooltip)

function Tip({ x, w, title, rows }: { x: number; w: number; title: string; rows: { key: ReactNode; value: string; name: string }[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [tw, setTw] = useState(140)
  useLayoutEffect(() => {
    if (ref.current) setTw(ref.current.offsetWidth)
  })
  const left = Math.min(Math.max(4, x - tw / 2), w - tw - 4)
  return (
    <div ref={ref} className="viz-tip" style={{ left }} aria-hidden>
      <div className="viz-tip-title">{title}</div>
      {rows.map((r, i) => (
        <div key={i} className="viz-tip-row">
          {r.key}
          <strong>{r.value}</strong>
          <span>{r.name}</span>
        </div>
      ))}
    </div>
  )
}

function useScrub(n: number) {
  const [idx, setIdx] = useState<number | null>(null)
  const timer = useRef<number | null>(null)
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])
  const onKey = (e: KeyboardEvent) => {
    if (!n) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      setIdx((i) => {
        const cur = i ?? (e.key === 'ArrowRight' ? -1 : n)
        return Math.min(n - 1, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1)))
      })
    } else if (e.key === 'Escape') setIdx(null)
  }
  const release = (touch: boolean) => {
    clear()
    if (touch) timer.current = window.setTimeout(() => setIdx(null), 2600)
    else setIdx(null)
  }
  return { idx, setIdx, onKey, release, clear }
}

// ------------------------------------------------------------------ linhas

export function LineChart({
  series,
  xLabels,
  yMin = 0,
  yMax,
  unit = '',
  height = 190,
  digits = 1,
  title,
  reference,
  formatX = (x) => x,
  endName = false,
}: {
  series: LineSeries[]
  /** valores do eixo x em ordem (ex.: datas) */
  xLabels: string[]
  yMin?: number
  yMax?: number
  unit?: string
  height?: number
  digits?: number
  title: string
  /** Linha de referência tracejada; `label` é o texto completo mostrado ao lado. */
  reference?: { value: number; label: string }
  /** Com uma série só, escreve o nome dela no fim da linha (não há legenda). */
  endName?: boolean
  formatX?: (x: string) => string
}) {
  const [wrap, width] = useWidth<HTMLDivElement>()
  const uid = useId()
  const n = xLabels.length
  const { idx, setIdx, onKey, release, clear } = useScrub(n)
  const multi = series.length > 1

  const values = series.flatMap((s) => s.points.map((p) => p.y).filter((v): v is number => v !== null))
  const top = yMax ?? niceMax(Math.max(reference?.value ?? 0, ...values, 1) * 1.08)
  const named = multi || endName
  const pad = { l: 34, r: named ? 74 : 44, t: 14, b: 26 }
  const iw = Math.max(40, width - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const X = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw)
  const Y = (v: number) => pad.t + ih - ((v - yMin) / (top - yMin || 1)) * ih
  const yt = ticks(yMin, top, 4)

  const byX = useMemo(() => series.map((s) => new Map(s.points.map((p) => [p.x, p.y]))), [series])

  // rótulos de fim de linha: só quando não colidem
  const ends = series.map((_s, si) => {
    for (let i = n - 1; i >= 0; i--) {
      const v = byX[si].get(xLabels[i])
      if (v !== null && v !== undefined) return { i, v }
    }
    return null
  })
  const endY = ends.map((e) => (e ? Y(e.v) : null))
  const labelOk = endY.map((y, i) => y !== null && endY.every((o, j) => j === i || o === null || Math.abs(o - y) > 13))

  const xTickEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 54))))
  // o último rótulo sempre aparece; o anterior some se ficar colado nele
  const showTick = (i: number) => i === n - 1 || (i % xTickEvery === 0 && n - 1 - i >= Math.ceil(xTickEvery * 0.75))

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    clear()
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const px = e.clientX - r.left
    const i = n <= 1 ? 0 : Math.round(((px - pad.l) / iw) * (n - 1))
    setIdx(Math.min(n - 1, Math.max(0, i)))
  }

  const empty = values.length === 0
  return (
    <figure className="viz" aria-labelledby={`${uid}-t`}>
      <figcaption id={`${uid}-t`} className="sr-only">
        {title}
      </figcaption>
      {multi && (
        <div className="viz-legend" aria-hidden>
          {series.map((s) => (
            <span key={s.id}>
              <i className={`viz-key-line s${s.slot}`} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div ref={wrap} className="viz-wrap">
        <svg
          width={width}
          height={height}
          className="chart"
          role="img"
          aria-label={`${title}. Use as setas para percorrer os valores.`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setIdx(null)}
        >
          {yt.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(v)} y2={Y(v)} className={v === yMin ? 'axis' : 'grid'} />
              <text x={pad.l - 6} y={Y(v) + 3.5} textAnchor="end" className="tabular">
                {fmt(v, 1)}
              </text>
            </g>
          ))}
          {xLabels.map((x, i) =>
            showTick(i) ? (
              <text key={x} x={X(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>
                {formatX(x)}
              </text>
            ) : null,
          )}
          {reference && reference.value <= top && (
            <g>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(reference.value)} y2={Y(reference.value)} className="viz-ref" />
              <text x={pad.l + iw + 4} y={Y(reference.value) + 3.5} className="viz-ref-text">
                {reference.label}
              </text>
            </g>
          )}
          {series.map((s, si) => {
            const segs: string[] = []
            const singles: [number, number][] = []
            let cur: [number, number][] = []
            const flush = () => {
              if (cur.length > 1) segs.push(cur.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(''))
              else if (cur.length === 1) singles.push(cur[0])
              cur = []
            }
            xLabels.forEach((x, i) => {
              const v = byX[si].get(x)
              if (v === null || v === undefined) flush()
              else cur.push([X(i), Y(v)])
            })
            flush()
            const end = ends[si]
            return (
              <g key={s.id} className={`viz-s s${s.slot}`}>
                {segs.map((d, k) => (
                  <path key={k} d={d} className="viz-line" />
                ))}
                {singles.map(([x, y], k) => (
                  <circle key={k} cx={x} cy={y} r={3} className="viz-dot" />
                ))}
                {end && <circle cx={X(end.i)} cy={Y(end.v)} r={4.5} className="viz-end" />}
                {end && labelOk[si] && (
                  <text x={X(end.i) + 9} y={Y(end.v) + 4} className="viz-end-label">
                    {named ? `${s.name} ` : ''}
                    {fmt(end.v, digits)}
                    {unit && !named ? ` ${unit}` : ''}
                  </text>
                )}
              </g>
            )
          })}
          {idx !== null && (
            <g pointerEvents="none">
              <line x1={X(idx)} x2={X(idx)} y1={pad.t} y2={pad.t + ih} className="viz-cross" />
              {series.map((s, si) => {
                const v = byX[si].get(xLabels[idx])
                return v === null || v === undefined ? null : <circle key={s.id} cx={X(idx)} cy={Y(v)} r={4.5} className={`viz-end viz-s s${s.slot}`} />
              })}
            </g>
          )}
          <rect
            x={pad.l - 10}
            y={0}
            width={iw + 20}
            height={height}
            fill="transparent"
            style={{ touchAction: 'pan-y' }}
            onPointerDown={onMove}
            onPointerMove={onMove}
            onPointerLeave={(e) => release(e.pointerType === 'touch')}
            onPointerUp={(e) => release(e.pointerType === 'touch')}
          />
        </svg>
        {idx !== null && (
          <Tip
            x={X(idx)}
            w={width}
            title={formatX(xLabels[idx])}
            rows={series.map((s, si) => {
              const v = byX[si].get(xLabels[idx])
              return {
                key: <i className={`viz-key-line s${s.slot}`} />,
                value: v === null || v === undefined ? 'sem registro' : `${fmt(v, digits)}${unit ? ` ${unit}` : ''}`,
                name: s.name,
              }
            })}
          />
        )}
        {empty && <p className="viz-empty">Sem registros neste período.</p>}
      </div>
      <TableView
        head={['Data', ...series.map((s) => s.name)]}
        rows={xLabels
          .map((x, i) => ({ x, i }))
          .filter(({ x }) => byX.some((m) => m.get(x) !== null && m.get(x) !== undefined))
          .map(({ x, i }) => [formatX(xLabels[i]), ...byX.map((m) => {
            const v = m.get(x)
            return v === null || v === undefined ? '—' : `${fmt(v, digits)}${unit ? ` ${unit}` : ''}`
          })])}
      />
    </figure>
  )
}

// ------------------------------------------------------------------ colunas

export function ColumnChart({
  data,
  unit = '',
  height = 170,
  digits = 0,
  title,
  target,
}: {
  data: { x: string; label: string; value: number | null; note?: string }[]
  unit?: string
  height?: number
  digits?: number
  title: string
  target?: { value: number; label: string } | null
}) {
  const [wrap, width] = useWidth<HTMLDivElement>()
  const uid = useId()
  const n = data.length
  const { idx, setIdx, onKey, release, clear } = useScrub(n)
  const vals = data.map((d) => d.value).filter((v): v is number => v !== null)
  const top = niceMax(Math.max(target?.value ?? 0, ...vals, 1) * 1.1)
  const pad = { l: 38, r: target ? 58 : 10, t: 16, b: 24 }
  const iw = Math.max(40, width - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const band = iw / Math.max(1, n)
  const bw = Math.min(24, Math.max(6, band - 6))
  const Y = (v: number) => pad.t + ih - (v / top) * ih
  const cx = (i: number) => pad.l + band * i + band / 2
  const lastIdx = (() => {
    for (let i = n - 1; i >= 0; i--) if (data[i].value !== null) return i
    return -1
  })()
  const yt = ticks(0, top, 4)

  const col = (i: number, v: number) => {
    const x = cx(i) - bw / 2
    const y = Y(v)
    const h = Math.max(0, pad.t + ih - y)
    const r = Math.min(4, h, bw / 2)
    return `M${x},${pad.t + ih}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${pad.t + ih}Z`
  }

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    clear()
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
    const i = Math.floor((e.clientX - r.left - pad.l) / band)
    setIdx(Math.min(n - 1, Math.max(0, i)))
  }

  const xEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 34))))
  return (
    <figure className="viz" aria-labelledby={`${uid}-t`}>
      <figcaption id={`${uid}-t`} className="sr-only">
        {title}
      </figcaption>
      <div ref={wrap} className="viz-wrap">
        <svg width={width} height={height} className="chart" role="img" aria-label={`${title}. Use as setas para percorrer os valores.`} tabIndex={0} onKeyDown={onKey} onBlur={() => setIdx(null)}>
          {yt.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(v)} y2={Y(v)} className={v === 0 ? 'axis' : 'grid'} />
              <text x={pad.l - 6} y={Y(v) + 3.5} textAnchor="end" className="tabular">
                {fmt(v, 1)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            d.value !== null && d.value > 0 ? <path key={d.x} d={col(i, d.value)} className={`viz-col ${idx === i ? 'is-on' : ''}`} /> : null,
          )}
          {data.map((d, i) =>
            i % xEvery === 0 || i === n - 1 ? (
              <text key={d.x} x={cx(i)} y={height - 8} textAnchor="middle">
                {d.label}
              </text>
            ) : null,
          )}
          {target && (
            <g>
              <line x1={pad.l} x2={pad.l + iw} y1={Y(target.value)} y2={Y(target.value)} className="viz-ref" />
              <text x={pad.l + iw + 4} y={Y(target.value) + 3.5} className="viz-ref-text">
                {target.label} {fmt(target.value, digits)}
              </text>
            </g>
          )}
          {lastIdx >= 0 && idx === null && data[lastIdx].value !== null && (
            <text x={cx(lastIdx)} y={Y(data[lastIdx].value as number) - 5} textAnchor="middle" className="viz-cap">
              {fmt(data[lastIdx].value as number, digits)}
            </text>
          )}
          <rect
            x={pad.l}
            y={0}
            width={iw}
            height={height}
            fill="transparent"
            style={{ touchAction: 'pan-y' }}
            onPointerDown={onMove}
            onPointerMove={onMove}
            onPointerLeave={(e) => release(e.pointerType === 'touch')}
            onPointerUp={(e) => release(e.pointerType === 'touch')}
          />
        </svg>
        {idx !== null && (
          <Tip
            x={cx(idx)}
            w={width}
            title={data[idx].note ?? data[idx].label}
            rows={[
              {
                key: <i className="viz-key-box" />,
                value: data[idx].value === null ? 'sem registro' : `${fmt(data[idx].value as number, digits)}${unit ? ` ${unit}` : ''}`,
                name: title,
              },
            ]}
          />
        )}
      </div>
      <TableView
        head={['Dia', title]}
        rows={data.map((d) => [d.note ?? d.label, d.value === null ? '—' : `${fmt(d.value, digits)}${unit ? ` ${unit}` : ''}`])}
      />
    </figure>
  )
}

// ------------------------------------------------------------------ tabela equivalente

export function TableView({ head, rows }: { head: string[]; rows: string[][] }) {
  if (!rows.length) return null
  return (
    <details className="viz-table">
      <summary>Ver tabela</summary>
      <div className="viz-table-scroll">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

// ------------------------------------------------------------------ medidor e números

/** Medidor: nome, barra e número na mesma linha. A trilha é um tom claro da mesma cor. */
export function Meter({
  label,
  value,
  max,
  unit,
  digits = 0,
  tone = 'accent',
  hint,
}: {
  label: string
  value: number
  max: number | null
  unit: string
  digits?: number
  tone?: 'accent' | 'water'
  /** Texto quando não há meta; null esconde. */
  hint?: string | null
}) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0
  const over = max ? value > max * 1.1 : false
  return (
    <div className={`meter meter-${tone} ${over ? 'is-over' : ''}`}>
      <div className="meter-top">
        <span className="meter-name">{label}</span>
        <span className="meter-fig">
          <strong>{fmt(value, digits)}</strong>
          {max ? ` / ${fmt(max, digits)}` : ''} {unit}
        </span>
      </div>
      {max ? (
        <div className="meter-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
          <span style={{ width: `${pct}%` }} />
        </div>
      ) : (
        hint !== null && <p className="meter-hint">{hint ?? 'Sem meta definida.'}</p>
      )}
      {over && <p className="meter-hint">Acima da meta do dia.</p>}
    </div>
  )
}

export function StatTile({ label, value, unit, sub, icon, trend }: { label: string; value: string; unit?: string; sub?: ReactNode; icon?: ReactNode; trend?: (number | null)[] }) {
  return (
    <div className="stat">
      <div className="stat-label">
        {icon}
        {label}
      </div>
      <div className="stat-value">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {sub && <div className="stat-sub">{sub}</div>}
      {trend && trend.filter((v) => v !== null).length > 1 && <Sparkline values={trend} />}
    </div>
  )
}

export function Sparkline({ values, width = 120, height = 28 }: { values: (number | null)[]; width?: number; height?: number }) {
  const nums = values.filter((v): v is number => v !== null)
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const X = (i: number) => 2 + (i / Math.max(1, values.length - 1)) * (width - 6)
  const Y = (v: number) => 3 + (1 - (v - min) / (max - min || 1)) * (height - 6)
  const segs: string[] = []
  let cur = ''
  values.forEach((v, i) => {
    if (v === null) {
      if (cur) segs.push(cur)
      cur = ''
    } else cur += `${cur ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`
  })
  if (cur) segs.push(cur)
  let last = -1
  for (let i = values.length - 1; i >= 0; i--)
    if (values[i] !== null) {
      last = i
      break
    }
  return (
    <svg width={width} height={height} className="spark" aria-hidden>
      {segs.map((d, i) => (
        <path key={i} d={d} />
      ))}
      {last >= 0 && <circle cx={X(last)} cy={Y(values[last] as number)} r={3} />}
    </svg>
  )
}

/** Anel de progresso (medidor radial de uma razão). */
export function Ring({ value, max, size = 76, stroke = 8, light, children, label }: { value: number; max: number; size?: number; stroke?: number; light?: boolean; children?: ReactNode; label: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className={`ring ${light ? 'ring-light' : ''}`} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="ring-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="ring-value"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  )
}
