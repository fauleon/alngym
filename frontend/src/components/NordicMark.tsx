/** Árvore geométrica inspirada na Yggdrasil: elemento decorativo, sem significado clínico. */
export function NordicMark() {
  return <svg className="nordic-mark" viewBox="0 0 400 400" fill="none" aria-hidden="true" focusable="false">
    <circle cx="200" cy="200" r="174" stroke="currentColor" strokeWidth=".7" />
    <circle cx="200" cy="200" r="145" stroke="currentColor" strokeWidth=".5" strokeDasharray="2 10" />
    <path d="M200 54V318M200 112L151 63M200 112L249 63M200 166L107 73M200 166L293 73M200 218L74 92M200 218L326 92M147 165V113M253 165V113M111 129H64M289 129H336M200 269L131 338M200 269L269 338M200 300L173 349M200 300L227 349M151 318H105M249 318H295" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    <path d="M200 31L207 42L200 53L193 42Z" fill="currentColor" />
  </svg>
}
