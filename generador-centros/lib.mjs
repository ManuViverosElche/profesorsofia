/**
 * Base común para generar el catálogo de colegios de cada comunidad a partir de sus datos abiertos.
 * Cada comunidad tiene su script `tools/centros/es-<id>.mjs`, que lee su fuente y llama a `escribirRegion`.
 *
 * Reglas: solo datos institucionales mínimos (código, nombre, tipo público/concertado/privado, localidad, CP).
 * Nada de teléfonos, direcciones, titulares ni personas. Citar siempre fuente y licencia.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
/** Carpeta de salida. En la publicación automática se cambia con CENTROS_SALIDA (la web sirve /centros/ desde la raíz). */
export const salida = process.env.CENTROS_SALIDA ? resolve(process.env.CENTROS_SALIDA) : resolve(raiz, 'public/centros')

/** Texto de una URL (o de un archivo local si se pasa `--archivo ruta`). */
export async function leerTexto(url, { codificacion = 'utf-8' } = {}) {
  const i = process.argv.indexOf('--archivo')
  if (i > 0) return new TextDecoder(codificacion).decode(await readFile(process.argv[i + 1]))
  const r = await fetch(url, { headers: { 'user-agent': 'ProfesorSofia-catalogo/1.0' } })
  if (!r.ok) throw new Error(`No se pudo descargar ${url} (${r.status})`)
  return new TextDecoder(codificacion).decode(await r.arrayBuffer())
}

/** CSV con comillas. `delim` ';' ',' o '\t'. Devuelve filas como objetos según la cabecera. */
export function parsearCsv(texto, delim = ';') {
  const filas = []
  let fila = [], celda = '', comillas = false
  const s = texto.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (comillas) {
      if (c === '"') { if (s[i + 1] === '"') { celda += '"'; i++ } else comillas = false } else celda += c
    } else if (c === '"') comillas = true
    else if (c === delim) { fila.push(celda); celda = '' }
    else if (c === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = '' }
    else if (c !== '\r') celda += c
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila) }
  const cab = filas.shift().map((x) => x.trim())
  return filas.filter((f) => f.length > 3).map((f) => Object.fromEntries(cab.map((k, i) => [k, (f[i] ?? '').trim()])))
}

const CONECTORES = new Set(['de', 'del', 'y', 'e', 'i', 'en', 'al', 'dels', 'd', 'l', 'da', 'do', 'das', 'dos', 'eta', 'ta', 'des', 'of', 'the'])
const ARTICULOS = new Set(['el', 'la', 'las', 'los', 'les', 'sa', 'ses', 'es', 'na'])
const SIGLAS = new Set([
  'CEIP', 'CRA', 'CEE', 'IES', 'CP', 'CC', 'II', 'III', 'IV', 'V', 'VI', 'FP', 'EI', 'EP', 'SL', 'CPI', 'CPEIP', 'CEP', 'CEO',
  'CPR', 'CEIPS', 'CPEE', 'CRIE', 'EEI', 'CPC', 'CAEP', 'SAFA', 'AMPA', 'ESO', 'CEI', 'CPM', 'CPEIPS', 'CER', 'CRAI', 'CPEB', 'CEPA', 'ZER', 'FEP', 'EE', 'CPREX', 'CEIPS', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII',
])
/** «CEIP EL TOSCAR» → «CEIP El Toscar»; «VIRGEN DE LA ASUNCIÓN» → «Virgen de la Asunción». Las siglas se respetan. */
export function titulo(s) {
  let previa = ''
  return String(s)
    .trim()
    .split(/(\s+|-|'|’|\/|\.)/)
    .map((p) => {
      if (!p || /^(\s+|-|'|’|\/|\.)$/.test(p)) return p
      const u = p.toUpperCase()
      const l = p.toLowerCase()
      const sigla = SIGLAS.has(u)
      const minuscula = !sigla && previa !== '' && (CONECTORES.has(l) || (ARTICULOS.has(l) && CONECTORES.has(previa)))
      previa = l
      if (sigla) return u
      return minuscula ? l : l.charAt(0).toUpperCase() + l.slice(1)
    })
    .join('')
    .replace(/([A-Za-zÀ-ÿ])['’]S\b/g, "$1's") // «King'S» → «King's»
    .replace(/ i$/, ' I') // «Jaume i» → «Jaume I»
    .replace(/\s+/g, ' ')
}

/** «PUERTO (EL)» → «El Puerto»; «Coruña, A» → «A Coruña». */
export function nombreLocalidad(s) {
  s = String(s).trim()
  let m = s.match(/^(.*) \((EL|LA|LES|LOS|LAS|L')\)$/i)
  if (m) return titulo(`${m[2]}${m[2].endsWith("'") ? '' : ' '}${m[1]}`)
  m = s.match(/^(.*), (EL|LA|LES|LOS|LAS|A|O|AS|OS|L')$/i)
  if (m) return titulo(`${m[2]}${m[2].endsWith("'") ? '' : ' '}${m[1]}`)
  return titulo(s)
}

const norm = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
/** Nombre en castellano de capitales y ciudades grandes (para que «Elche», «San Sebastián» o «Gerona» se encuentren). */
const ALIAS = {
  elx: 'Elche', alacant: 'Alicante', valencia: 'Valencia', 'castello de la plana': 'Castellón de la Plana', alcoi: 'Alcoy',
  'vila real': 'Villarreal', xativa: 'Játiva', denia: 'Denia', gandia: 'Gandía', borriana: 'Burriana', 'la vall d uixo': 'La Vall de Uxó',
  'sant vicent del raspeig': 'San Vicente del Raspeig', ontinyent: 'Onteniente', alzira: 'Alcira', sagunt: 'Sagunto', petrer: 'Petrel',
  oriola: 'Orihuela', donostia: 'San Sebastián', 'donostia san sebastian': 'San Sebastián', 'vitoria gasteiz': 'Vitoria', bilbo: 'Bilbao',
  'a coruna': 'La Coruña', ourense: 'Orense', lleida: 'Lérida', girona: 'Gerona', 'iruna pamplona': 'Pamplona', iruna: 'Pamplona',
  eivissa: 'Ibiza', 'ma': 'Mahón', mao: 'Mahón', 'palma': 'Palma de Mallorca', 'santa cruz de tenerife': 'Santa Cruz de Tenerife',
  'las palmas de gran canaria': 'Las Palmas de Gran Canaria', cordoba: 'Córdoba', 'l hospitalet de llobregat': 'Hospitalet de Llobregat',
  'sant cugat del valles': 'San Cugat del Vallés', terrassa: 'Tarrasa', 'sabadell': 'Sabadell', 'badalona': 'Badalona', 'tarragona': 'Tarragona',
  'sant boi de llobregat': 'San Baudilio de Llobregat', 'vilanova i la geltru': 'Villanueva y Geltrú', 'figueres': 'Figueras', 'mataro': 'Mataró',
  'reus': 'Reus', 'manresa': 'Manresa', 'vic': 'Vich', 'olot': 'Olot', 'tortosa': 'Tortosa', 'cornella de llobregat': 'Cornellá de Llobregat',
  'santiago de compostela': 'Santiago de Compostela', 'vigo': 'Vigo', 'lugo': 'Lugo', 'ferrol': 'Ferrol', 'pontevedra': 'Pontevedra',
}
export const aliasEs = (nombre) => {
  const a = ALIAS[norm(nombre)]
  return a && norm(a) !== norm(nombre) ? a : undefined
}

/**
 * Escribe los ficheros de una comunidad.
 * @param {object} r  { id, nombre, fuente, url, licencia, fecha, centros: [{ prov:{id,nombre}, localidad, codigo, nombre, regimen:'pub'|'conc'|'priv', cp }] }
 */
export async function escribirRegion(r) {
  const vistos = new Set()
  const provincias = new Map()
  for (const x of r.centros) {
    if (!x.codigo || !x.nombre || !x.localidad || !x.prov?.id || vistos.has(x.codigo)) continue
    vistos.add(x.codigo)
    if (!provincias.has(x.prov.id)) provincias.set(x.prov.id, { nombre: x.prov.nombre, loc: new Map() })
    const p = provincias.get(x.prov.id)
    const clave = nombreLocalidad(x.localidad)
    if (!p.loc.has(clave)) p.loc.set(clave, [])
    p.loc.get(clave).push({ c: String(x.codigo), n: titulo(x.nombre), r: x.regimen, p: String(x.cp ?? '').padStart(5, '0').slice(-5).replace(/^0{5}$/, '') })
  }
  await mkdir(salida, { recursive: true })
  const lista = []
  const ficheros = []
  for (const [id, p] of [...provincias].sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, 'es'))) {
    const localidades = [...p.loc]
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([n, centros]) => {
        const es = aliasEs(n)
        return { n, ...(es ? { es } : {}), centros: centros.sort((a, b) => a.n.localeCompare(b.n, 'es')) }
      })
    const archivo = `${r.id}-${id}.json`
    ficheros.push([archivo, JSON.stringify({ localidades }) + '\n'])
    lista.push({ id, nombre: p.nombre, archivo, centros: localidades.reduce((n, l) => n + l.centros.length, 0), localidades: localidades.length })
  }
  const total = lista.reduce((n, p) => n + p.centros, 0)
  // Salvaguarda: si la fuente cambia de formato y casi desaparecen los centros, se conserva lo anterior y se falla.
  try {
    const antes = JSON.parse(await readFile(resolve(salida, `region-${r.id}.json`), 'utf8'))
    const totalAntes = antes.provincias.reduce((n, p) => n + p.centros, 0)
    if (total < totalAntes * 0.7) throw new Error(`${r.nombre}: ahora hay ${total} centros y antes ${totalAntes}; no se sobrescribe`)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  if (total < 20) throw new Error(`${r.nombre}: solo ${total} centros; algo falla en la fuente`)
  for (const [archivo, contenido] of ficheros) await writeFile(resolve(salida, archivo), contenido)
  const { centros: _omitido, ...meta } = r
  await writeFile(resolve(salida, `region-${r.id}.json`), JSON.stringify({ ...meta, provincias: lista }, null, 1) + '\n')
  console.log(`${r.nombre}: ${total} centros en ${lista.length} provincias`)
  return total
}
