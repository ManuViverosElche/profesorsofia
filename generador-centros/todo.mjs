#!/usr/bin/env node
/**
 * Regenera todo el catálogo de colegios: ejecuta cada `es-*.mjs` (una comunidad cada uno) y une los resultados en
 * public/centros/index.json. Uso: `npm run centros` (todas) · `npm run centros -- es-vc es-ml` (solo algunas).
 * Si una comunidad falla se conserva su última versión y se avisa; el resto sigue.
 */
import { spawnSync } from 'node:child_process'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
import { salida } from './lib.mjs'
const pedidas = process.argv.slice(2)
const scripts = (await readdir(aqui)).filter((f) => /^es-.*\.mjs$/.test(f)).sort()
for (const s of scripts) {
  if (pedidas.length && !pedidas.includes(s.replace('.mjs', ''))) continue
  const r = spawnSync(process.execPath, [resolve(aqui, s)], { stdio: 'inherit' })
  if (r.status !== 0) console.warn(`⚠ ${s} falló: se conserva la versión anterior de esa comunidad.`)
}
const regiones = []
for (const f of (await readdir(salida)).filter((f) => /^region-.*\.json$/.test(f)).sort()) {
  regiones.push(JSON.parse(await readFile(resolve(salida, f), 'utf8')))
}
regiones.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
await writeFile(resolve(salida, 'index.json'), JSON.stringify({ regiones }, null, 1) + '\n')
console.log(`index.json: ${regiones.length} comunidades, ${regiones.reduce((n, r) => n + r.provincias.reduce((m, p) => m + p.centros, 0), 0)} centros`)
