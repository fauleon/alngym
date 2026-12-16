import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react'
import { Check, Eye, EyeOff, X } from 'lucide-react'
import { Field } from './ui'

const COMMON = ['1234567890', '12345678910', 'senha12345', 'mudar12345', 'qwertyuiop', 'abcdefghij', 'password12', 'senhasenha']

export function passwordChecks(pw: string, username?: string, current?: string) {
  const uname = (username ?? '').toLowerCase().split('@')[0]
  return [
    { ok: pw.length >= 10, text: 'Pelo menos 10 caracteres' },
    { ok: pw.length > 0 && new Set(pw).size >= 4 && !COMMON.includes(pw.toLowerCase()), text: 'Nada de sequências ou senhas comuns' },
    { ok: !(uname.length >= 4 && pw.toLowerCase().includes(uname)), text: 'Sem o seu nome de usuário' },
    ...(current !== undefined ? [{ ok: pw.length > 0 && pw !== current, text: 'Diferente da senha atual' }] : []),
  ]
}

export function strengthOf(pw: string): number {
  if (!pw) return 0
  let score = 0
  if (pw.length >= 10) score++
  if (pw.length >= 14) score++
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length
  if (kinds >= 3) score++
  if (pw.length >= 18 || (kinds === 4 && pw.length >= 12)) score++
  return Math.max(1, Math.min(4, score))
}

const STRENGTH_TEXT = ['', 'fraca', 'razoável', 'boa', 'forte']

export function PasswordRules({ pw, username, current }: { pw: string; username?: string; current?: string }) {
  const checks = passwordChecks(pw, username, current)
  const level = strengthOf(pw)
  return (
    <div className="stack-sm">
      <div className="strength" data-level={level} aria-hidden>
        <span />
        <span />
        <span />
        <span />
      </div>
      {pw && <p className="faint">Força: {STRENGTH_TEXT[level]}</p>}
      <ul className="pw-rules" aria-label="Regras da senha">
        {checks.map((c) => (
          <li key={c.text} className={`pw-rule ${c.ok ? 'ok' : ''}`}>
            {c.ok ? <Check size={15} aria-hidden /> : <X size={15} aria-hidden />}
            <span>
              {c.text}
              <span className="sr-only">{c.ok ? ': atendido' : ': pendente'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: string }>(
  function PasswordInput({ label, error, hint, id, ...rest }, ref) {
    const auto = useId()
    const iid = id ?? auto
    const [show, setShow] = useState(false)
    return (
      <Field label={label} error={error} hint={hint} htmlFor={iid}>
        <div className="pw-wrap">
          <input
            ref={ref}
            id={iid}
            className="input"
            type={show ? 'text' : 'password'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            {...rest}
          />
          <button type="button" className="pw-toggle" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show} onClick={() => setShow((s) => !s)}>
            {show ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
          </button>
        </div>
      </Field>
    )
  },
)
