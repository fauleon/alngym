import { useEffect, useRef, useState } from 'react'
import { Watch } from 'lucide-react'
import { Button } from './ui'

interface Characteristic extends EventTarget { value?: DataView; startNotifications(): Promise<Characteristic> }
interface Device extends EventTarget { name?: string; gatt?: { connected: boolean; disconnect(): void; connect(): Promise<{ getPrimaryService(id: string): Promise<{ getCharacteristic(id: string): Promise<Characteristic> }> }> } }
interface Bluetooth { requestDevice(options: { filters: { services: string[] }[] }): Promise<Device> }

export function WatchConnect() {
  const bluetooth = (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth
  const device = useRef<Device | null>(null)
  const cleanup = useRef<() => void>(() => {})
  const [busy, setBusy] = useState(false)
  const [connected, setConnected] = useState(false)
  const [name, setName] = useState('')
  const [reading, setReading] = useState<{ bpm: number; at: number } | null>(null)
  const [now, setNow] = useState(Date.now())
  const [message, setMessage] = useState('')
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => { clearInterval(timer); cleanup.current(); device.current?.gatt?.disconnect() } }, [])
  async function connect() {
    if (!bluetooth) return
    setBusy(true); setMessage(''); setReading(null)
    try {
      const chosen = await bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] })
      device.current = chosen
      const server = await chosen.gatt?.connect()
      if (!server) throw new Error('O dispositivo não disponibilizou uma conexão de batimentos.')
      const service = await server.getPrimaryService('heart_rate')
      const characteristic = await service.getCharacteristic('heart_rate_measurement')
      const update = () => {
        const data = characteristic.value
        if (!data || data.byteLength < 2) return
        const wide = Boolean(data.getUint8(0) & 1)
        if (wide && data.byteLength < 3) return
        setReading({ bpm: wide ? data.getUint16(1, true) : data.getUint8(1), at: Date.now() })
      }
      const disconnected = () => { setConnected(false); setReading(null); setMessage('Dispositivo desconectado. Conecte novamente para retomar.') }
      characteristic.addEventListener('characteristicvaluechanged', update)
      chosen.addEventListener('gattserverdisconnected', disconnected)
      cleanup.current = () => { characteristic.removeEventListener('characteristicvaluechanged', update); chosen.removeEventListener('gattserverdisconnected', disconnected) }
      await characteristic.startNotifications()
      setName(chosen.name || 'Sensor cardíaco'); setConnected(true)
    } catch (error) {
      cleanup.current(); device.current?.gatt?.disconnect(); setConnected(false)
      setMessage(error instanceof Error && error.name === 'NotFoundError' ? 'Busca cancelada ou nenhum sensor selecionado.' : 'Não foi possível conectar. Verifique se o relógio transmite batimentos por Bluetooth padrão.')
    } finally { setBusy(false) }
  }
  const fresh = connected && reading && now - reading.at < 15000
  const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (isAppleMobile) return <section className="device-panel">
    <div className="device-heading"><Watch size={32} aria-hidden /><div><h2>Amazfit Active 2</h2><p className="faint">Seu treino também está no pulso.</p></div></div>
    <div className="device-reading"><strong>—</strong><span>Sem dados sincronizados<br /><small>Integração ainda não ativada</small></span></div>
    <p>O ALN Gym ainda não recebe dados do seu relógio. No iPhone, a conexão precisa passar pelo Zepp ou pelo Apple Saúde.</p>
    <details><summary>Como preparar seu iPhone</summary><p className="small">Mantenha o relógio sincronizado com o Zepp. Nas opções de conexão do Zepp, autorize o Apple Saúde e confira quais categorias aparecem no app Saúde. Isso prepara os dados no iPhone, mas ainda não os envia ao ALN Gym.</p></details>
    <p className="faint small">A sincronização depende da integração oficial Zepp ou de uma versão iOS com acesso autorizado ao Saúde. Métricas disponíveis variam por relógio e permissão.</p>
  </section>
  return <section className="device-panel">
    <div className="device-heading"><Watch size={30} aria-hidden /><div><h2>Seu relógio. Seu ritmo.</h2><p className="faint">Amazfit Active 2 · conexão experimental</p></div></div>
    <div className="device-reading"><strong>{fresh ? reading.bpm : '—'}</strong><span>bpm<br /><small>{connected ? name : 'Nenhum sensor conectado'}</small></span></div>
    <p className="small">Conecte um sensor que transmita frequência cardíaca por Bluetooth. O Active 2 só aparecerá se disponibilizar esse serviço; parear com o Zepp não garante essa transmissão.</p>
    {bluetooth && window.isSecureContext ? <Button loading={busy} variant={connected ? 'secondary' : 'primary'} onClick={connected ? () => { cleanup.current(); device.current?.gatt?.disconnect(); setConnected(false); setReading(null) } : () => void connect()}>{connected ? 'Desconectar' : 'Buscar sensor Bluetooth'}</Button> : <p className="small">A conexão direta não está disponível neste navegador. Experimente Chrome no Android ou computador, em HTTPS ou localhost. Safari no iPhone não oferece esse recurso.</p>}
    <p className="faint small">Leitura ao vivo somente nesta tela, sem salvar ou alterar seu treino. Histórico Zepp ainda não sincronizado.</p>
    {message && <p role="status" className="small">{message}</p>}
  </section>
}
