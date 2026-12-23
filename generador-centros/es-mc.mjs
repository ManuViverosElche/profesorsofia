/**
 * Región de Murcia. Fuente: Comunidad Autónoma de la Región de Murcia · Datos Abiertos · «Sedes de los Centros Educativos de la Región de Murcia»
 * (API JSON del Mapa Escolar de Murcia Educa) https://datosabiertos.regiondemurcia.es/catalogo/dataset/sedes-de-los-centros-educativos-de-la-region-de-murcia
 * Licencia: Aviso legal de Datos Abiertos en la Región de Murcia (reutilización comercial y no comercial con cita de la fuente; Ley 37/2007)
 */
import { escribirRegion, leerTexto } from './lib.mjs'

const API = 'https://datosabiertos.regiondemurcia.es/api/3/action/package_show?id=sedes-de-los-centros-educativos-de-la-region-de-murcia'
const ficha = await (await fetch(API)).json()
const recurso = ficha.result.resources.find((r) => r.format === 'JSON')
const centros = JSON.parse(await leerTexto(recurso.url))

/** titularidad: P = público, C = privado concertado, N = privado no concertado. */
const REGIMEN = { P: 'pub', C: 'conc', N: 'priv' }

/**
 * La fuente da solo el nombre propio («SANTÍSIMA CRUZ»): se antepone el tipo según `denCorta` para que se reconozca («CEIP Santísima Cruz»).
 * Privados e integrados públicos llevan «Colegio»; los centros extranjeros ya traen un nombre descriptivo.
 */
const PREFIJO = { 'CE INF-PRI': 'CEIP', CRA: 'CRA', 'CP PRI': 'CP', CEE: 'CEE' }
const nombreCentro = (x) => {
  const n = x.dencen.replace(/\s+/g, ' ').trim()
  if (/^(CEIP|CRA|CP|CEE|CC|Colegio|Centro|Escuela|Instituto)\b/i.test(n) || x.denCorta === 'CEXTRAN ESP') return n
  return `${PREFIJO[x.denCorta] ?? 'Colegio'} ${n}`
}

await escribirRegion({
  id: 'es-mc',
  nombre: 'Región de Murcia',
  fuente: 'Comunidad Autónoma de la Región de Murcia · Datos Abiertos · Sedes de los Centros Educativos de la Región de Murcia',
  url: 'https://datosabiertos.regiondemurcia.es/catalogo/dataset/sedes-de-los-centros-educativos-de-la-region-de-murcia',
  licencia: 'Aviso legal de Datos Abiertos en la Región de Murcia (reutilización con cita de la fuente)',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  // «primaria === S»: la propia fuente marca los centros que imparten Educación Primaria (excluye escuelas infantiles, aulas hospitalarias, IES, FP, adultos, música…).
  centros: centros
    .filter((x) => x.primaria === 'S' && REGIMEN[x.titularidad])
    .map((x) => ({
      prov: { id: '30', nombre: 'Murcia' },
      localidad: x.muncen,
      codigo: x.codcen,
      nombre: nombreCentro(x),
      regimen: REGIMEN[x.titularidad],
      cp: x.cpcen,
    })),
})
