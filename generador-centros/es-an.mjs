/**
 * Andalucía. Fuente: Junta de Andalucía · Portal de datos abiertos · «Directorio de centros docentes no universitarios de Andalucía»
 * https://www.juntadeandalucia.es/datosabiertos/portal/dataset/directorio-de-centros-docentes-de-andalucia  (CC BY 4.0)
 *
 * Cada fila trae marcadores S/N por enseñanza y titularidad (pub_pri, priv_c_pri, priv_noc_pri, …), de modo que sí se
 * distingue concertado (priv_c_*) de privado no concertado (priv_noc_*).
 * Los «centros docentes privados extranjeros» van en otro conjunto de datos sin enseñanzas, y no se incluyen.
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const BASE = 'https://www.juntadeandalucia.es/datosabiertos/portal'
const ficha = await (await fetch(`${BASE}/api/3/action/package_show?id=directorio-de-centros-docentes-de-andalucia`)).json()
// Recurso más reciente del directorio (los de años anteriores y la nomenclatura de variables se descartan).
const recurso = ficha.result.resources
  .filter((r) => r.format === 'CSV' && /^CSV - Curso/i.test(r.name))
  .sort((a, b) => String(b.created).localeCompare(String(a.created)))[0]
// La ficha apunta al host interno del CKAN; el mismo fichero se sirve desde el portal público.
const url = recurso.url.replace(/^https:\/\/[^/]+\/datosabiertos\/portal\//, `${BASE}/`)
const filas = parsearCsv(await leerTexto(url), ';')

const S = (v) => v === 'S'
/** Abreviatura que se antepone al nombre (en los privados, el nombre ya suele incluir «Colegio…» o ninguna). */
const PREFIJO = {
  'Colegio de Educación Infantil y Primaria': 'CEIP',
  'Colegio de Educación Primaria': 'CEP',
  'Colegio Público Rural': 'CPR',
  'Centro Específico de Educación Especial': 'CEE',
  'Centro Docente Privado de Educación Especial': 'CEE',
}

const centros = []
for (const x of filas) {
  const nombre = x.D_ESPECIFICA.trim()
  if (!nombre || !/^\d{5}$/.test(x.cod_municipio)) continue
  const especial = /Educación Especial/i.test(x.D_DENOMINA)
  const pub = S(x.pub_pri)
  const conc = S(x.priv_c_pri) || (especial && S(x.priv_c_ee))
  const priv = S(x.priv_noc_pri) || (especial && S(x.priv_noc_ee))
  // Solo centros con Educación Primaria (o específicos de Educación Especial).
  if (!(pub || conc || priv || (especial && x.D_TIPO === 'Público'))) continue
  const regimen = x.D_TIPO === 'Público' ? 'pub' : conc ? 'conc' : 'priv'
  const prefijo = PREFIJO[x.D_DENOMINA]
  centros.push({
    prov: { id: x.cod_municipio.slice(0, 2), nombre: x.D_PROVINCIA },
    localidad: x.D_MUNICIPIO,
    codigo: x.codigo,
    nombre: prefijo ? `${prefijo} ${nombre}` : nombre,
    regimen,
    cp: x.C_POSTAL,
  })
}

await escribirRegion({
  id: 'es-an',
  nombre: 'Andalucía',
  fuente: 'Junta de Andalucía · Datos abiertos · Directorio de centros docentes no universitarios de Andalucía',
  url: 'https://www.juntadeandalucia.es/datosabiertos/portal/dataset/directorio-de-centros-docentes-de-andalucia',
  licencia: 'CC BY 4.0',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  centros,
})
