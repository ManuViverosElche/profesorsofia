/**
 * Euskadi / País Vasco. Fuente: Gobierno Vasco · Open Data Euskadi
 *  · «Centros docentes no universitarios de Euskadi»  https://opendata.euskadi.eus/catalogo/-/centros-docentes-no-universitarios-euskadi/
 *  · «Modelos lingüísticos impartidos en los centros docentes no universitarios de Euskadi»
 *    https://opendata.euskadi.eus/catalogo/-/modelos-linguisticos-impartidos-en-los-centros-docentes-no-universitarios-de-euskadi/
 *  (ambos CC BY 4.0). Los CSV vienen en Windows-1252.
 *
 * El directorio da el centro y su red (Departamento de Educación / otras públicas / privada), pero no lo que se imparte;
 * el segundo fichero lista una fila por centro y nivel, y de ahí se saca qué centros tienen Educación Primaria (nivel PRIM).
 * LA FUENTE NO DISTINGUE concertado de privado: solo dice «PRIBATUA/PRIVADA». Por eso toda la red privada va como 'priv'
 * (no se inventa el concierto) y la región lleva una `nota` que lo avisa.
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const BASE = 'https://opendata.euskadi.eus/contenidos/ds_localizaciones'
const URL_DIRECTORIO = `${BASE}/centros_docentes_no_universit/es_euskadi/adjuntos/dirgennouniv.csv`
const URL_NIVELES = `${BASE}/centros_modelos_linguisticos/es_euskadi/adjuntos/modelos_reggen.csv`

const directorio = parsearCsv(await leerTexto(URL_DIRECTORIO, { codificacion: 'windows-1252' }), ';')

// El CSV de niveles trae la cabecera desalineada con los datos, así que se lee por posición: el nivel (PRIM, ESO, …) es un
// campo de texto de la fila y el código del centro va en la primera columna.
const conPrimaria = new Set()
const lineas = (await leerTexto(URL_NIVELES, { codificacion: 'windows-1252' })).split(/\r?\n/)
for (const linea of lineas.slice(1)) {
  const c = linea.split(';')
  if (c.length > 20 && c.slice(20).some((v) => v.trim() === 'PRIM')) conPrimaria.add(c[0].trim())
}
if (conPrimaria.size < 300) throw new Error(`Fichero de niveles sospechoso: solo ${conPrimaria.size} centros con Primaria`)

let fecha = ''
try {
  const r = await fetch(URL_DIRECTORIO, { method: 'HEAD' })
  const lm = r.headers.get('last-modified')
  if (lm) fecha = new Date(lm).toISOString().slice(0, 10)
} catch {}

const PROVINCIAS = { 'ARABA/ÁLAVA': { id: '01', nombre: 'Araba/Álava' }, GIPUZKOA: { id: '20', nombre: 'Gipuzkoa' }, BIZKAIA: { id: '48', nombre: 'Bizkaia' } }
/** Centros específicos de Educación Especial (públicos CEE y privados CPEE): sin nivel PRIM propio, pero con alumnado de edad de Primaria. */
const ESPECIAL = new Set(['CEE', 'CPEE'])
const PREFIJO = { CEIP: 'CEIP', CPI: 'CPI', CEE: 'CEE', CPEE: 'CEE' }

await escribirRegion({
  id: 'es-pv',
  nombre: 'Euskadi',
  fuente: 'Gobierno Vasco · Open Data Euskadi · Centros docentes no universitarios de Euskadi (+ Modelos lingüísticos, para los niveles)',
  url: 'https://opendata.euskadi.eus/catalogo/-/centros-docentes-no-universitarios-euskadi/',
  licencia: 'CC BY 4.0',
  fecha,
  nota: 'La fuente no distingue concertado de privado: toda la red privada figura como «privado».',
  centros: directorio
    .filter((x) => PROVINCIAS[x.DTERRC] && (conPrimaria.has(x.CCEN) || ESPECIAL.has(x.DGENRC)))
    .map((x) => ({
      prov: PROVINCIAS[x.DTERRC],
      localidad: x.DMUNIC,
      codigo: x.CCEN,
      nombre: PREFIJO[x.DGENRC] ? `${PREFIJO[x.DGENRC]} ${x.NOM}` : x.NOM,
      regimen: x.DTITUC === 'PRIVADA' ? 'priv' : 'pub',
      cp: x.CPOS,
    })),
})
