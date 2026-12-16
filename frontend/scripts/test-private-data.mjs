import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

// Resolve imports TypeScript sem extensão, como o bundler do app; Node 24 remove os tipos.
registerHooks({ resolve(specifier, context, nextResolve) {
  try { return nextResolve(specifier, context) }
  catch (error) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context)
    throw error
  }
} })

function storage() {
  const values = {}
  Object.defineProperties(values, {
    getItem: { value: (key) => values[key] ?? null },
    setItem: { value: (key, value) => { values[key] = String(value) } },
    removeItem: { value: (key) => { delete values[key] } },
  })
  return values
}
globalThis.sessionStorage = storage()
globalThis.localStorage = storage()
globalThis.window = new EventTarget()
const { enqueue, flushQueue } = await import('../src/lib/queue.ts')
const { clearPrivateData, PRIVATE_DATA_CLEARED } = await import('../src/lib/privateData.ts')

test('logout limpa dados temporários e interrompe reenvios da conta anterior', async () => {
  localStorage.setItem('alngym.rest', '{"sid":"sessao-antiga"}')
  localStorage.setItem('alngym.sw.sessao.item', '{"acc":5000}')
  localStorage.setItem('preferencia', 'escuro')
  sessionStorage.setItem('alngym.rest.min', '1')
  for (const id of ['a', 'b']) enqueue({ pid: 'me', sid: 'sessao-antiga', at: 1,
    body: { event_uuid: id, item_id: id, set_index: 1 } })
  let calls = 0, callbacks = 0, events = 0, finish
  window.addEventListener(PRIVATE_DATA_CLEARED, () => events++)
  globalThis.fetch = async () => {
    calls++
    await new Promise(resolve => { finish = resolve })
    return new Response('{}', { headers: { 'content-type': 'application/json' } })
  }
  const pending = flushQueue(() => callbacks++)
  clearPrivateData()
  finish()
  await pending
  await flushQueue(() => callbacks++)
  assert.equal(calls, 1)
  assert.equal(callbacks, 0)
  assert.equal(events, 1)
  assert.equal(sessionStorage.getItem('alngym.queue'), null)
  assert.equal(sessionStorage.getItem('alngym.rest.min'), null)
  assert.equal(localStorage.getItem('alngym.rest'), null)
  assert.equal(localStorage.getItem('alngym.sw.sessao.item'), null)
  assert.equal(localStorage.getItem('preferencia'), 'escuro')
})
