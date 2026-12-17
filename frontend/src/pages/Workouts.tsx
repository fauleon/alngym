import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, errorMessage } from '../api/client'
import type { Week } from '../api/types'
import { useLibrary } from '../api/hooks'
import { AppBar, Page, Button, Input, Select, TextArea, Check, ErrorBlock } from '../components/ui'
import { useAuth } from '../state/auth'
import { useToast } from '../state/toast'
import { todayIn } from '../lib/format'
import { uuid } from '../lib/device'

type Item = { variant_id: string; sets_min?: number | null; sets_max?: number | null; reps_min?: number | null; reps_max?: number | null; hold_s?: number | null; rest_s_min?: number | null; rest_s_max?: number | null; duration_min_s?: number | null; duration_max_s?: number | null; load_kg?: number | null; notes?: string | null; per_side?: boolean; block?: string | null }
type Workout = { id: string; name: string; focuses: string[]; items: Item[]; revision: number; archived: boolean; favorite: boolean }
const empty = (): Workout => ({ id: '', name: '', focuses: [], items: [], revision: 0, archived: false, favorite: false })
export default function Workouts() {
  const { user } = useAuth()
  const toast = useToast()
  const qc = useQueryClient()
  const lib = useLibrary()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Workout | null>(null)
  const [schedule, setSchedule] = useState<Workout | null>(null)
  const [date, setDate] = useState(todayIn(user?.timezone ?? 'America/Sao_Paulo'))
  const pendingSchedule = useRef<{ key: string; id: string } | null>(null)
  const [modelPreview, setModelPreview] = useState<Workout[] | null>(null)
  const [reportGuidance, setReportGuidance] = useState(false)
  const [scope, setScope] = useState('date')
  const [intent, setIntent] = useState('add')
  const [pick, setPick] = useState('')
  const [customName, setCustomName] = useState('')
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState<Workout | null>(null)
  const [archived, setArchived] = useState(false)
  const q = useQuery({ queryKey: ['p', 'me', 'workouts'], queryFn: () => api<Workout[]>('/p/me/workouts') })
  const agenda = useQuery({ queryKey: ['p', 'me', 'week', date], queryFn: () => api<Week>(`/p/me/week?start=${date}`), enabled: !!schedule })
  const draftKey = `alngym.draft.${user?.id ?? ''}`
  useEffect(() => { try { const saved = sessionStorage.getItem(draftKey); if (saved) setEditing(JSON.parse(saved)) } catch { /* invalid draft */ } }, [draftKey])
  useEffect(() => { if (editing) { try { sessionStorage.setItem(draftKey, JSON.stringify(editing)) } catch { /* storage unavailable */ } } }, [editing, draftKey])
  const refresh = () => qc.invalidateQueries({ queryKey: ['p'] })
  const run = async (action: () => Promise<void>) => { setBusy(true); try { await action(); await refresh() } catch (e) { if (e instanceof ApiError && e.status === 412 && e.data.current) setConflict(e.data.current as Workout); toast(errorMessage(e), 'error') } finally { setBusy(false) } }
  const save = () => run(async () => {
    if (!editing) return
    const w = await api<Workout>(`/p/me/workouts${editing.id ? `/${editing.id}` : ''}`, { method: editing.id ? 'PATCH' : 'POST', headers: editing.id ? { 'If-Match': String(editing.revision) } : undefined, body: editing })
    setEditing(null); setConflict(null); sessionStorage.removeItem(draftKey); toast('Ficha sincronizada. Agende para aplicar ao treino.', 'success'); setSchedule(w)
  })
  const patchItem = (index: number, changes: Partial<Item>) => setEditing(w => w && ({ ...w, items: w.items.map((i, n) => n === index ? { ...i, ...changes } : i) }))
  const reorder = (index: number, direction: number) => setEditing(w => { if (!w) return w; const items = [...w.items]; const to = index + direction; if (to < 0 || to >= items.length) return w; [items[index], items[to]] = [items[to], items[index]]; return { ...w, items } })
  const names = new Map((lib.data ?? []).map(v => [v.id, v]))
  return <><AppBar title="Meus treinos" back="/semana" /><Page>
    <div className="row-wrap"><Button onClick={() => { setEditing(empty()); setConflict(null) }}>Novo treino</Button><Link className="btn btn-secondary" to="/perfil/ficha">Editar agenda atual</Link></div>
    <p className="muted">Suas fichas são editáveis. Orientações e restrições continuam identificadas na execução.</p>
    {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
    {!editing && <>
      <Input label="Buscar por nome, foco ou equipamento" value={search} onChange={e => setSearch(e.target.value)} />
      <Check checked={archived} onChange={setArchived}>Mostrar arquivados</Check>
      {(q.data ?? []).filter(w => w.archived === archived && `${w.name} ${w.focuses.join(' ')} ${w.items.map(i => names.get(i.variant_id)?.equipment ?? '').join(' ')}`.toLowerCase().includes(search.toLowerCase())).sort((a,b) => Number(b.favorite)-Number(a.favorite)).map(w => <section key={w.id} className="card stack">
        <h2 className="section-title">{w.favorite ? '★ ' : ''}{w.name}</h2><p className="small muted">{w.focuses.join(' · ')} · {w.items.length} exercícios · revisão {w.revision}</p>
        <p className="small">{w.items.map(i => names.get(i.variant_id)?.name ?? i.variant_id).join(' · ')}</p>
        <div className="row-wrap"><Button size="sm" onClick={() => { setEditing(structuredClone(w)); setConflict(null) }}>Editar treino</Button><Button size="sm" variant="secondary" onClick={() => setSchedule(w)} disabled={w.archived}>Agendar</Button>
          <Button size="sm" variant="ghost" onClick={() => void run(async () => { await api(`/p/me/workouts/${w.id}/duplicate`, { method:'POST' }); toast('Cópia criada.', 'success') })}>Duplicar</Button>
          <Button size="sm" variant="ghost" onClick={() => void run(async () => { await api(`/p/me/workouts/${w.id}/${w.archived ? 'restore' : 'archive'}`, { method:'POST' }) })}>{w.archived ? 'Restaurar' : 'Arquivar'}</Button></div>
      </section>)}
      <section className="card stack"><h2 className="section-title">Modelo de retorno · 7 dias</h2><p className="small">Bicicleta e blocos curtos conforme o documento v2. Copiar o modelo não concede orientação individual nem altera seu histórico.</p><Button variant="secondary" loading={busy} onClick={() => void run(async () => { const rows = await api<Workout[]>('/p/me/workout-models/retorno-v2', { body: {} }); setModelPreview(rows); toast('Sete fichas copiadas para sua biblioteca.', 'success') })}>Copiar modelo para meus treinos</Button></section>
    </>}
    {modelPreview && <section className="card stack"><h2 className="section-title">Prévia do modelo semanal</h2>{modelPreview.map((w,i)=><p className="small" key={w.id}><strong>{['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'][i]}: {w.name}</strong><br />{w.items.map(it=>names.get(it.variant_id)?.name??it.variant_id).join(' · ')}</p>)}<Input label="Aplicar a partir de" type="date" min={todayIn(user?.timezone ?? 'America/Sao_Paulo')} value={date} onChange={e=>setDate(e.target.value)} /><p className="small">Substitui o planejamento recorrente dos sete dias a partir desta data. Exceções por data e sessões anteriores permanecem. Revise cada ficha antes de executar.</p>{user?.username==='auleon.aln' && <Check checked={reportGuidance} onChange={setReportGuidance}>Registrar no meu perfil a orientação médica relatada no documento: superiores, inferiores e bicicleta, com ajustes de apoio, amplitude e tolerância.</Check>}<Button loading={busy} onClick={()=>void run(async()=>{await api('/p/me/workout-models/retorno-v2',{body:{start:date,schedule:true,report_guidance:reportGuidance}});setModelPreview(null);toast('Modelo agendado.','success')})}>Aplicar os sete dias</Button><Button variant="ghost" onClick={()=>setModelPreview(null)}>Manter somente na biblioteca</Button></section>}
    {editing && <section className="card stack"><h2 className="section-title">{editing.id ? 'Editar ficha pessoal' : 'Criar treino'}</h2>
      <Input label="Nome" value={editing.name} onChange={e => setEditing({ ...editing, name:e.target.value })} maxLength={120} />
      <Input label="Focos (separados por vírgula)" value={editing.focuses.join(', ')} onChange={e => setEditing({ ...editing, focuses:e.target.value.split(',').map(s => s.trim()) })} />
      <Check checked={editing.favorite} onChange={favorite => setEditing({ ...editing, favorite })}>Favorito</Check>
      {editing.items.map((item,index) => <div key={`${item.variant_id}-${index}`} className="card stack">
        <strong>{index + 1}. {names.get(item.variant_id)?.name ?? item.variant_id}</strong><div className="grid-2">
        <Input label="Séries" type="number" min={1} max={20} value={item.sets_max ?? ''} onChange={e => patchItem(index,{sets_min:Number(e.target.value)||null,sets_max:Number(e.target.value)||null})} />
        <Input label="Repetições" type="number" min={1} max={200} value={item.reps_max ?? ''} onChange={e => patchItem(index,{reps_min:Number(e.target.value)||null,reps_max:Number(e.target.value)||null})} />
        <Input label="Isometria (s)" type="number" min={1} value={item.hold_s ?? ''} onChange={e => patchItem(index,{hold_s:Number(e.target.value)||null})} />
        <Input label="Descanso (s)" type="number" min={0} value={item.rest_s_max ?? ''} onChange={e => patchItem(index,{rest_s_min:Number(e.target.value),rest_s_max:Number(e.target.value)})} />
        <Input label="Carga (kg), opcional" type="number" min={0} step="0.5" value={item.load_kg ?? ''} onChange={e => patchItem(index,{load_kg:e.target.value === '' ? null : Number(e.target.value)})} />
        <Input label="Duração (min), para cardio" type="number" min={1} value={item.duration_max_s ? item.duration_max_s/60 : ''} onChange={e => patchItem(index,{duration_min_s:Number(e.target.value)*60||null,duration_max_s:Number(e.target.value)*60||null})} />
        </div><Check checked={!!item.per_side} onChange={per_side => patchItem(index,{per_side})}>Por lado</Check><TextArea label="Amplitude, alternativa e notas" value={item.notes ?? ''} onChange={e => patchItem(index,{notes:e.target.value})} />
        <div className="row-wrap"><Button size="sm" variant="secondary" disabled={!index} onClick={() => reorder(index,-1)}>Subir</Button><Button size="sm" variant="secondary" disabled={index === editing.items.length-1} onClick={() => reorder(index,1)}>Descer</Button><Button size="sm" variant="ghost" onClick={() => setEditing({ ...editing,items:editing.items.filter((_,n)=>n!==index) })}>Retirar</Button></div>
      </div>)}
      <Input label="Buscar exercício" value={search} onChange={e => setSearch(e.target.value)} />
      <Select label="Adicionar exercício do catálogo" value={pick} onChange={e => setPick(e.target.value)}><option value="">Escolha</option>{(lib.data??[]).filter(v=>`${v.name} ${v.group} ${v.equipment}`.toLowerCase().includes(search.toLowerCase())).map(v=><option key={v.id} value={v.id}>{v.name} · {v.group}</option>)}</Select>
      <Button variant="secondary" disabled={!pick} onClick={() => { setEditing({ ...editing, items:[...editing.items,{variant_id:pick,sets_min:1,sets_max:1,reps_min:10,reps_max:10,rest_s_min:90,rest_s_max:90}] }); setPick('') }}>Adicionar exercício</Button>
      <Input label="Ou crie um exercício pessoal" value={customName} onChange={e=>setCustomName(e.target.value)} />
      <Button variant="secondary" disabled={customName.trim().length<2} loading={busy} onClick={() => void run(async()=>{ const v=await api<{id:string}>('/p/me/variants',{body:{name:customName}});setEditing(w=>w&&({...w,items:[...w.items,{variant_id:v.id,sets_min:1,sets_max:1,reps_min:10,reps_max:10,rest_s_min:90,rest_s_max:90}]}));setCustomName('') })}>Criar e adicionar</Button>
      {conflict && <div role="alert" className="state-panel s-yellow"><p>Outra versão foi salva: {conflict.name}, revisão {conflict.revision}. Seu texto continua aqui. Revise antes de tentar salvar novamente.</p><Button variant="secondary" onClick={()=>{setEditing({...editing,revision:conflict.revision});setConflict(null)}}>Manter meu rascunho para revisão</Button><Button variant="ghost" onClick={()=>{setEditing(conflict);setConflict(null)}}>Carregar versão do servidor</Button></div>}
      <p className="small faint">Rascunho preservado nesta aba até sincronizar. Será limpo ao sair da conta.</p>
      <div className="btn-row"><Button variant="ghost" onClick={()=>{setEditing(null);sessionStorage.removeItem(draftKey)}}>Cancelar edição</Button><Button loading={busy} disabled={editing.name.trim().length<2 || !!conflict} onClick={()=>void save()}>Salvar ficha</Button></div>
    </section>}
    {schedule && <section className="card stack"><h2 className="section-title">Agendar {schedule.name}</h2><p className="small">Planejado na data: {agenda.data?.days.find(d=>d.date===date)?.items.map(i=>i.variant.name).join(" · ") || "Nenhum bloco carregado"}</p><Input label="Primeira data afetada" type="date" min={todayIn(user?.timezone ?? 'America/Sao_Paulo')} value={date} onChange={e=>setDate(e.target.value)} /><Select label="Aplicar" value={scope} onChange={e=>setScope(e.target.value)}><option value="date">Só nesta data</option><option value="future">Neste dia da semana, a partir desta data</option></Select><Select label="Como combinar" value={intent} onChange={e=>setIntent(e.target.value)}><option value="add">Adicionar como bloco, preservando o restante</option><option value="replace">Substituir os blocos desta data/dia</option></Select><p className="small">{intent==='replace'?'O planejamento escolhido será substituído.':'Os blocos existentes serão mantidos e a bicicleta não será duplicada.'} Sessões realizadas permanecem intactas.</p><Button loading={busy} onClick={()=>void run(async()=>{const key=JSON.stringify([date,schedule.id,schedule.revision,scope,intent]);if(pendingSchedule.current?.key!==key)pendingSchedule.current={key,id:uuid()};await api(`/p/me/schedule/${date}`,{method:'PUT',body:{workout_id:schedule.id,revision:schedule.revision,scope,intent,operation_id:pendingSchedule.current.id}});pendingSchedule.current=null;setSchedule(null);toast('Treino agendado e sincronizado.','success')})}>Confirmar agendamento</Button><Button variant="ghost" onClick={()=>setSchedule(null)}>Cancelar</Button></section>}
  </Page></>
}
