import { createContext, useContext, type ReactNode } from 'react'

// "me" para o próprio aluno; id do paciente quando um profissional vinculado está olhando.
const PidContext = createContext<{ pid: string; base: string }>({ pid: 'me', base: '' })

export function PatientProvider({ pid, base, children }: { pid: string; base: string; children: ReactNode }) {
  return <PidContext.Provider value={{ pid, base }}>{children}</PidContext.Provider>
}

export const usePid = () => useContext(PidContext).pid
/** Prefixo de rota: '' para o aluno, '/pro/p/:pid' para o profissional. */
export const useBase = () => useContext(PidContext).base
