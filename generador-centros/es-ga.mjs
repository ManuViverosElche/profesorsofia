/**
 * Galicia. Fuente: Xunta de Galicia · Portal de datos abertos · «Centros educativos de Galicia» (conxunto 0257)
 * https://abertos.xunta.gal/catalogo/ensino-formacion/-/dataset/0257/centros-educativos-galicia
 * Licenza: Creative Commons BY SA 4.0 (reconocimiento + compartir igual). Fonte: Consellería de Educación, Ciencia,
 * Universidades e Formación Profesional. Un CSV por provincia, actualización diaria.
 *
 * El CSV abierto trae tipo de centro, titularidad (Pública/Privada) y si «ten algún ensino concertado», pero NO las etapas.
 * Para saber qué centros imparten Primaria se usan las exportaciones CSV (mismo formato de columnas) del buscador oficial
 * de la misma Consellería (https://www.edu.xunta.gal/centroseducativos/): «Educación primaria» (plan LOMLOE, réxime
 * xeral-ordinario) y «Currículos estranxeiros». Los centros de educación especial se toman del tipo de centro (CEE, CEEPR).
 *
 * Régimen: Pública → 'pub'; Privada con «algún ensino concertado» → 'conc'; Privada sin concierto → 'priv'.
 * Limitación: el indicador de concierto es del centro, no de la etapa (un privado con concierto solo en ESO figuraría 'conc').
 * Si el buscador no responde, el script falla (no se publica un catálogo incompleto) y se conserva la versión anterior.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { escribirRegion, leerTexto, parsearCsv, salida } from './lib.mjs'

const FICHA = 'https://abertos.xunta.gal/catalogo/ensino-formacion/-/dataset/0257/centros-educativos-galicia'
const BUSCADOR = 'https://www.edu.xunta.gal/centroseducativos/'
const UA = { 'user-agent': 'ProfesorSofia-catalogo/1.0' }
const espera = () => AbortSignal.timeout(60_000)

// 1. Ficha: enlaces de descarga CSV (uno por provincia), fecha de actualización y licencia.
const html = await (await fetch(FICHA, { headers: UA, signal: espera() })).text()
const enlaces = [...new Set([...html.matchAll(/href="(https:\/\/abertos\.xunta\.gal\/[^"]*descarga-directa-ficheiro\.csv)"/g)].map((m) => m[1]))]
if (enlaces.length !== 4) throw new Error(`Se esperaban 4 CSV provinciales en la ficha y hay ${enlaces.length}`)
const texto = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const actualizacion = texto.match(/Data de actualización:\s*(\d{2})-(\d{2})-(\d{4})/)
const licencia = texto.match(/Licenza: (.+?) Fonte de datos/)?.[1]?.trim()
if (!actualizacion || !licencia) throw new Error('No se pudo leer la fecha o la licencia de la ficha')
const fecha = `${actualizacion[3]}-${actualizacion[2]}-${actualizacion[1]}`

const abiertos = []
for (const url of enlaces) abiertos.push(...parsearCsv(await leerTexto(url), ','))

// 2. Buscador oficial: códigos de centros que imparten una enseñanza (exportación CSV de la búsqueda).
async function codigosConEnsino(filtros) {
  const r0 = await fetch(BUSCADOR, { headers: UA, signal: espera() })
  const pagina = await r0.text()
  const cookies = r0.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const token = pagina.match(/name="OWASP_CSRFTOKEN" value='([^']+)'/)?.[1]
  if (!token) throw new Error('El buscador de centros no devolvió token')
  const r = await fetch(BUSCADOR + 'BuscaCentros.do', {
    method: 'POST',
    headers: { ...UA, cookie: cookies, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ OWASP_CSRFTOKEN: token, 'DIALOG-EVENT-buscar': 'Buscar', ...filtros }),
    signal: espera(),
  })
  const resultado = await r.text()
  const exportar = resultado.match(/href="(BuscaCentros\.do\?[^"]*6578706f7274=1[^"]*)"/)?.[1]
  if (!exportar) throw new Error(`El buscador no devolvió resultados para ${JSON.stringify(filtros)}`)
  const csv = await fetch(BUSCADOR + exportar.replace(/&amp;/g, '&'), { headers: { ...UA, cookie: cookies }, signal: espera() })
  const filas = parsearCsv(await csv.text(), ',')
  const total = Number(resultado.match(/(\d+) elementos atopados/)?.[1])
  if (!filas.length || filas.length !== total) throw new Error(`Exportación incompleta (${filas.length} de ${total}) para ${JSON.stringify(filtros)}`)
  return new Set(filas.map((x) => x['Código']))
}
const primaria = await codigosConEnsino({ plan: '140', rexime: '1', ensinoPrincipal: '25' }) // Educación primaria (LOMLOE)
const extranxeiros = await codigosConEnsino({ plan: '50', rexime: '1', ensinoPrincipal: '340' }) // Currículos estranxeiros
const ESPECIAL = new Set(['CEE', 'CEEPR'])

const PROVINCIAS = { 15: 'A Coruña', 27: 'Lugo', 32: 'Ourense', 36: 'Pontevedra' }
const incluido = (x) => !/Casa Tut\./.test(x.Nome) && (primaria.has(x['Código']) || extranxeiros.has(x['Código']) || ESPECIAL.has(x['Tipo de centro']))
const regimen = (x) => (x.TITULARIDADE === 'Pública' ? 'pub' : x.TITULARIDADE === 'Privada' ? (x.ENSINO_CONCERTADO === 'Si' ? 'conc' : 'priv') : null)

await escribirRegion({
  id: 'es-ga',
  nombre: 'Galicia',
  fuente: 'Xunta de Galicia · Portal de datos abertos · Centros educativos de Galicia (Consellería de Educación, Ciencia, Universidades e Formación Profesional)',
  url: FICHA,
  licencia,
  fecha,
  centros: abiertos
    .filter((x) => PROVINCIAS[x['Código'].slice(0, 2)] && regimen(x) && incluido(x))
    .map((x) => ({
      prov: { id: x['Código'].slice(0, 2), nombre: PROVINCIAS[x['Código'].slice(0, 2)] },
      localidad: x.Concello,
      codigo: x['Código'],
      nombre: x.Nome,
      regimen: regimen(x),
      cp: x['Cód. postal'],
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

/** Artículos gallegos tras el tipo de centro («CEIP A Maía», «CPI O Cruce»): `titulo` los deja en minúscula como conector. */
await corregirNombres('es-ga', (n) =>
  n
    .replace(/^Cprex\b/, "CPREX")
    .replace(/^((?:CEIP|CPI|CRA|CPR|CPREX|CEP|CEE|CEEPR|EEI)(?: Plurilingüe)?) (a|o)\b/, (_, tipo, art) => `${tipo} ${art.toUpperCase()}`)
    .replace(/\b(Xxiii|Xiii|Viii|Vii|Xii)\b/g, (m) => m.toUpperCase()),
)
