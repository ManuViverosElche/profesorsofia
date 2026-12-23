/**
 * Extremadura. Fuente: Junta de Extremadura · «Centros educativos en Extremadura» (XLSX, CC BY 4.0 según datos.gob.es)
 * https://datos.gob.es/es/catalogo/a11002926-centros-educativos-en-extremadura
 *
 * Limitaciones de la fuente (se avisan en la app):
 *  - No trae código oficial de centro: el identificador es derivado (provincia + localidad + nombre) y puede cambiar si cambia el nombre.
 *  - No trae código postal.
 *  - No distingue concertado de privado: todo lo privado figura como «privado».
 */
import { readFile } from 'node:fs/promises'
import { escribirRegion, titulo } from './lib.mjs'
import { leerXlsx } from './xlsx.mjs'

const URL_XLSX = 'https://www.juntaex.es/documents/77055/5801338/Centros_educativos.xlsx'
const i = process.argv.indexOf('--archivo')
const buf = i > 0 ? await readFile(process.argv[i + 1]) : Buffer.from(await (await fetch(URL_XLSX, { headers: { 'user-agent': 'ProfesorSofia-catalogo/1.0' } })).arrayBuffer())
const filas = leerXlsx(buf)

const PROV = { BADAJOZ: { id: '06', nombre: 'Badajoz' }, 'CÁCERES': { id: '10', nombre: 'Cáceres' } }
const TIPOS_EXCLUIDOS = /Infantil|Adultos|Idiomas|Música|Danza|Arte|Formación Profesional|F\.P\.|Deportivas|Garantía|Aula Adscrita|Instituto|Secundaria/i
/** Prefijo del tipo si el nombre no lo trae ya. */
const prefijo = (tipo, nombre) => {
  if (/^(C\.?E\.?I\.?P\.?|C\.?R\.?A\.?|C\.?E\.?E\.?|C\.?P\.?|COLEGIO|CENTRO|ESCUELA|I\.?E\.?S\.?)\b/i.test(nombre)) return ''
  if (/Agrupado/i.test(tipo)) return 'CRA '
  if (/Educación Especial/i.test(tipo)) return 'CEE '
  if (/Público/i.test(tipo)) return 'CEIP '
  return 'Colegio '
}
const limpia = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const publicado = new Date().toISOString().slice(0, 10)
await escribirRegion({
  id: 'es-ex',
  nombre: 'Extremadura',
  fuente: 'Junta de Extremadura · Centros educativos en Extremadura',
  url: 'https://datos.gob.es/es/catalogo/a11002926-centros-educativos-en-extremadura',
  licencia: 'CC BY 4.0',
  fecha: publicado,
  nota: 'Extremadura publica su listado sin distinguir concertados de privados: todos los centros privados aparecen como «Privado».',
  centros: filas
    .filter((x) => x['E. Primaria'] && PROV[x.PROVINCIA] && !(TIPOS_EXCLUIDOS.test(x['TIPO CENTRO']) && !/Primaria|con varias/i.test(x['TIPO CENTRO'])))
    .map((x) => ({
      prov: PROV[x.PROVINCIA],
      localidad: x.LOCALIDAD,
      codigo: `EX-${PROV[x.PROVINCIA].id}-${limpia(x.LOCALIDAD)}-${limpia(x.CENTRO.replace(/\./g, ''))}`,
      nombre: prefijo(x['TIPO CENTRO'], x.CENTRO) + titulo(x.CENTRO.replace(/\b(C\.?E\.?I\.?P\.?)\s*/i, 'CEIP ').replace(/\b(C\.?R\.?A\.?)\s*/i, 'CRA ').replace(/\b(C\.?E\.?E\.?)\s*/i, 'CEE ')),
      regimen: /Públ/i.test(x['PÚBLICO/PRIVADO']) ? 'pub' : 'priv',
      cp: '',
    })),
})
