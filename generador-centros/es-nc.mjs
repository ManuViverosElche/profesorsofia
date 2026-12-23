/**
 * Comunidad Foral de Navarra. Fuente: Gobierno de Navarra · Datos abiertos · «Centros educativos» (un CSV por curso)
 * https://datosabiertos.navarra.es/es/dataset/centros-educativos  (CC BY 4.0)
 *
 * La fuente trae `Naturaleza` = Público | Concertado | Privado y una columna Sí/No por enseñanza
 * («Infantil 2º ciclo y Primaria (4-12 años)»). Se toma siempre el CSV del curso más reciente.
 * Los centros de educación especial (nombre corto «EE …») se incluyen aunque no marquen esa columna.
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const API = 'https://datosabiertos.navarra.es/api/3/action/package_show?id=centros-educativos'
const ficha = await (await fetch(API, { headers: { 'user-agent': 'ProfesorSofia-catalogo/1.0' } })).json()
const curso = (r) => Number(r.name.match(/(\d{4})-\d{4}/)?.[1] ?? 0)
const recurso = ficha.result.resources.filter((r) => r.format === 'CSV' && curso(r)).sort((a, b) => curso(b) - curso(a))[0]
const filas = parsearCsv(await leerTexto(recurso.url), ',')

const REGIMEN = { 'Público': 'pub', Concertado: 'conc', Privado: 'priv' }
const PRIMARIA = 'Infantil 2º ciclo y Primaria (4-12 años)'

/** Prefijos genéricos de la denominación oficial («Haur eta Lehen H.I.P. X», «Colegio Publico de Ed. Infantil y Primaria de X»…). */
const PREFIJO = /^(C\.P\. Ed\. Infantil y Primaria\/Haur eta Lehen H\.I\.P\.|Colegio P[úu]blico de Ed\. Infantil y Primaria( de)?|Colegio P[úu]blico|Haur eta Lehen Hezkuntzako (Ikastetxe Publikoa|I\.P\.)|Haur eta Lehen H\.I\. Pribatua|Haur eta Lehen H\.I\.P\.|CPEIP\/HLHIP|CPEIP|HLHIP)\s*/i
function nombre(x) {
  const partes = x.Nombre.split(' / ').map((p) => p.replace(PREFIJO, '').replace(/\s+(HLHIP|HH-LH|I\. ?P\.|Haur eta Lehen Hezkuntzako Ikastetxe Publikoa)$/i, '').trim()).filter(Boolean)
  const n = partes[0] ?? x.Nombre
  const corto = x['Nombre corto']
  if (x.Naturaleza === 'Público' && /^(CPEIP|CEIP)\b/.test(corto)) return `CPEIP ${n}`
  if (/^EE\b/.test(corto)) return `CEE ${n}`
  if (/^C\.Con\.|^C\. Pri\./.test(corto) && !/^(Colegio|Centro|Escuela)\b/i.test(n)) return `Colegio ${n}`
  if (/^Ik\b/.test(corto) && !/ikastola/i.test(n)) return `${n} Ikastola`
  return n
}
/** «Pamplona / Iruña» se conserva bilingüe (así se encuentra por cualquiera de los dos nombres); se quita el municipio entre paréntesis. */
const localidad = (t) => t.replace(/\s*\(.*\)\s*$/, '').trim()

await escribirRegion({
  id: 'es-nc',
  nombre: 'Navarra',
  fuente: `Gobierno de Navarra · Datos abiertos · Centros educativos (${recurso.name})`,
  url: 'https://datosabiertos.navarra.es/es/dataset/centros-educativos',
  licencia: 'CC BY 4.0',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  centros: filas
    .filter((x) => REGIMEN[x.Naturaleza] && /^\d{8}$/.test(x['Código']) && (x[PRIMARIA] === 'Sí' || /^EE\b/.test(x['Nombre corto'])))
    .map((x) => ({
      prov: { id: '31', nombre: 'Navarra' },
      localidad: localidad(x.Localidad),
      codigo: x['Código'],
      nombre: nombre(x),
      regimen: REGIMEN[x.Naturaleza],
      cp: x.CP,
    })),
})
