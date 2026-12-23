/**
 * Comunidad de Madrid. Fuente: Portal de datos abiertos de la Comunidad de Madrid · «Centros educativos de la comunidad de Madrid»
 * https://datos.comunidad.madrid/dataset/centros_educativos  (Creative Commons Attribution 4.0, cc-by)
 * Consejería de Educación, Ciencia y Universidades · Subdirección General de Régimen Jurídico. Actualización anual.
 *
 * El CSV trae TITULARIDAD (PÚBLICO / PRIVADO / PRIVADO CONCERTADO), la tipología del centro (COD_TIPO) y la situación
 * administrativa (solo se usan los ALTA). No trae las etapas que imparte cada centro, así que se filtra por tipología.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { escribirRegion, leerTexto, parsearCsv, salida } from './lib.mjs'

const API = 'https://datos.comunidad.madrid/api/3/action/package_show?id=centros_educativos'
const ficha = await (await fetch(API, { headers: { 'user-agent': 'ProfesorSofia-catalogo/1.0' } })).json()
const recurso = ficha.result.resources.find((r) => r.format === 'CSV')
const filas = parsearCsv(await leerTexto(recurso.url), ';')

const REGIMEN = { 'PÚBLICO': 'pub', 'PRIVADO CONCERTADO': 'conc', 'PRIVADO': 'priv' }
/**
 * Tipologías con alumnado de Primaria: 012 CP PRI, 013 CPR PRI, 014 CP INF-PRI (CEIP), 015 CPR INF-PRI, 016 centro integrado
 * música + primaria + secundaria, 020/021 educación especial, 070/072/073 colegios con primaria y secundaria,
 * 094 centro docente extranjero en España (ver filtro de nombres abajo).
 */
const TIPOS = new Set(['012', '013', '014', '015', '016', '020', '021', '070', '072', '073', '094'])
/** La tipología 094 mezcla colegios con guarderías, academias y escuelas de negocios: se descartan por el nombre. */
const NO_ES_COLEGIO = /NURSERY|\bNIDO\b|KINDER|MATERNELLE|MATERNA\b|INFANT SCHOOL|FORMACION|BUSINESS|MARKETING|COMUNICACION|ESNE|VATEL|BELLEZA|IMAGEN|STUDEY|SIXTH FORM|LEARNING CENTER|LMI COLLEGE|KORS ACADEMY|BREWSTER SPAIN/i

const limpiarNombre = (x) => {
  let n = x.CENTRO.replace(/¿/g, "'") // «KING¿S» (error de codificación en origen)
  if (x.COD_TIPO === '094') n = n.replace(/\s*\([^)]*\)\s*$/, '') // «(BRITANICO)», «(EE.UU.)»…
  return n.replace(/\s+/g, ' ').trim()
}

await escribirRegion({
  id: 'es-md',
  nombre: 'Comunidad de Madrid',
  fuente: 'Comunidad de Madrid · Portal de datos abiertos · Centros educativos de la comunidad de Madrid',
  url: 'https://datos.comunidad.madrid/dataset/centros_educativos',
  licencia: 'Creative Commons Attribution 4.0 (CC BY 4.0)',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  centros: filas
    .filter((x) => x['SITUACIÓN'] === 'ALTA' && TIPOS.has(x.COD_TIPO) && REGIMEN[x.TITULARIDAD])
    .filter((x) => x.COD_TIPO !== '094' || !NO_ES_COLEGIO.test(x.CENTRO))
    .map((x) => ({
      prov: { id: '28', nombre: 'Madrid' },
      localidad: x.MUNICIPIO,
      codigo: x.CODIGO,
      nombre: limpiarNombre(x),
      regimen: REGIMEN[x.TITULARIDAD],
      cp: /^\d{5}$/.test(x.CDPOSTAL) ? x.CDPOSTAL : '',
    })),
})

/**
 * `titulo` (lib.mjs) deja en minúscula/«Capitalizada» algunas siglas y números romanos; se corrigen en los ficheros ya escritos.
 */
async function corregirNombres(id, arreglar) {
  const region = JSON.parse(await readFile(resolve(salida, `region-${id}.json`), 'utf8'))
  for (const p of region.provincias) {
    const f = resolve(salida, p.archivo)
    const datos = JSON.parse(await readFile(f, 'utf8'))
    for (const l of datos.localidades) for (const c of l.centros) c.n = arreglar(c.n)
    await writeFile(f, JSON.stringify(datos) + '\n')
  }
}

await corregirNombres('es-md', (n) =>
  n
    .replace(/\b(Xxiii|Xiii|Viii|Vii|Xii)\b/g, (m) => m.toUpperCase())
    .replace(/(\w)'S\b/g, "$1's") // «King'S College» → «King's College»
    .replace(/ (Of|And|The)\b/g, (m) => m.toLowerCase()), // colegios extranjeros: «School Of Madrid» → «School of Madrid»
)
