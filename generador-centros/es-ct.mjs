/**
 * Cataluña. Fuente: Generalitat de Catalunya · Departament d'Educació i Formació Professional · Dades obertes (Socrata)
 *  - «Directori de centres docents anual. Base 2020»  https://analisi.transparenciacatalunya.cat/d/kvmv-ahh4
 *    (un registro por centro y curso; se usa el último curso publicado).
 *  - «Concerts educatius: Unitat, alumnes, dotació de plantilla i despesa»  https://analisi.transparenciacatalunya.cat/d/8spq-9nx7
 *    (para distinguir los centros privados con concierto en Primaria / Educación especial).
 * Licencia: «Llicència oberta d'ús d'informació - Catalunya» (reutilización y obras derivadas permitidas; hay que citar
 * «Generalitat de Catalunya. Departament d'Educació i Formació Professional» e informar de la fecha de actualización).
 *
 * El directorio solo distingue naturaleza Públic/Privat. El concierto se toma del dataset de concerts del último curso
 * publicado: privado con unidades concertadas de Primaria (o de Educación especial) → 'conc'; resto de privados → 'priv'.
 * Un centro privado muy reciente (posterior al último curso de concerts) figurará como 'priv' hasta que se publique.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { escribirRegion, leerTexto, parsearCsv, salida } from './lib.mjs'

const SOCRATA = 'https://analisi.transparenciacatalunya.cat'
const DIRECTORIO = `${SOCRATA}/resource/kvmv-ahh4`
const CONCERTS = `${SOCRATA}/resource/8spq-9nx7`
const UA = { 'user-agent': 'ProfesorSofia-catalogo/1.0' }

/** Consulta SoQL (JSON) a un recurso de Socrata. */
async function soql(recurso, params) {
  const url = `${recurso}.json?${new URLSearchParams(params)}`
  const r = await fetch(url, { headers: UA })
  if (!r.ok) throw new Error(`No se pudo descargar ${url} (${r.status})`)
  return r.json()
}

const [{ max: curso }] = await soql(DIRECTORIO, { $select: 'max(curs) as max' })
const [{ max: cursoConcerts }] = await soql(CONCERTS, { $select: 'max(curs_escolar) as max' })
const meta = await (await fetch(`${SOCRATA}/api/views/kvmv-ahh4.json`, { headers: UA })).json()
if (!curso || !cursoConcerts) throw new Error('No se pudo determinar el último curso publicado')

// ≈5.400 centros por curso: cabe en una sola página (límite SoQL 50.000), con orden estable por si algún día no cupiera.
const filas = parsearCsv(
  await leerTexto(
    `${DIRECTORIO}.csv?${new URLSearchParams({
      $select: 'codi_centre,denominaci_completa,codi_naturalesa,nom_municipi,codi_postal,epri,ee,estr',
      $where: `curs='${curso}'`,
      $order: 'codi_centre',
      $limit: '50000',
    })}`,
  ),
  ',',
)
if (filas.length >= 50000) throw new Error('El directorio supera el límite de una página: añadir paginación ($offset)')

const concertados = new Set(
  (
    await soql(CONCERTS, {
      $select: 'codi_centre',
      $where: `curs_escolar='${cursoConcerts}' AND (unitats_concertades_pri>0 OR unitats_concertades_ede>0)`,
      $limit: '50000',
    })
  ).map((x) => x.codi_centre),
)

/** Provincias: los 2 primeros dígitos del código de centro coinciden con el código INE. */
const PROVINCIAS = { '08': 'Barcelona', '17': 'Girona', '25': 'Lleida', '43': 'Tarragona' }
/** «Escoles amb plans estrangers»: el directorio no dice la etapa; se descartan las escuelas de negocios, estética y similares. */
const NO_ES_COLEGIO = /BUSINESS|HAIR ACADEMY|EPITECH|FEDA |PRESCHOOL|INFANZIA|INSTITUTE OF ARTS/i

/** Aulas y unidades de hospitales (HDA, URPIJ, AH, UTCA…): están en el directorio como «centros» pero no son colegios que se elijan. */
const UNIDAD_HOSPITALARIA = /^(HDA|URPIJ|AH|UH|UTCA|UCA|ECID)(-[A-Z]+)?\s/

const regimen = (x) => (x.codi_naturalesa === '1' ? 'pub' : x.codi_naturalesa === '2' ? (concertados.has(x.codi_centre) ? 'conc' : 'priv') : null)

await escribirRegion({
  id: 'es-ct',
  nombre: 'Catalunya',
  fuente: "Generalitat de Catalunya · Departament d'Educació i Formació Professional · Directori de centres docents (y Concerts educatius)",
  url: 'https://analisi.transparenciacatalunya.cat/d/kvmv-ahh4',
  licencia: "Llicència oberta d'ús d'informació - Catalunya",
  fecha: new Date(meta.rowsUpdatedAt * 1000).toISOString().slice(0, 10),
  curso,
  centros: filas
    .filter((x) => PROVINCIAS[x.codi_centre.slice(0, 2)] && regimen(x))
    .filter((x) => !UNIDAD_HOSPITALARIA.test(x.denominaci_completa))
    .filter((x) => x.epri === 'EPRI' || x.ee === 'EE' || (x.estr === 'ESTR' && !NO_ES_COLEGIO.test(x.denominaci_completa)))
    .map((x) => ({
      prov: { id: x.codi_centre.slice(0, 2), nombre: PROVINCIAS[x.codi_centre.slice(0, 2)] },
      localidad: x.nom_municipi,
      codigo: x.codi_centre,
      nombre: x.denominaci_completa,
      regimen: regimen(x),
      cp: x.codi_postal,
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

await corregirNombres('es-ct', (n) =>
  n
    .replace(/\b(Zer|Fep|Ee|Xxiii|Xiii|Viii|Vii|Xii)\b/g, (m) => m.toUpperCase())
    .replace(/(\w)'S\b/g, "$1's")
    .replace(/ (Of|And|The)\b/g, (m) => m.toLowerCase()),
)
