/**
 * Illes Balears. Fuente: Govern de les Illes Balears · Dades Obertes · «Directori de centres educatius de les Illes Balears»
 * https://intranet.caib.es/opendatacataleg/dataset/e72cb8c4-c7a4-4da1-b9dc-db6a14830db0  (catálogo CKAN de opendata del Govern; también en datos.gob.es)
 * Licencia: Creative Commons Attribution (CC BY)
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const API = 'https://intranet.caib.es/opendatacataleg/api/3/action/package_show?id=directori-de-centres-educatius-de-les-illes-balears'
const ficha = await (await fetch(API)).json()
const recurso = ficha.result.resources.find((r) => (r.format ?? '').toUpperCase() === 'CSV')
const filas = parsearCsv(await leerTexto(recurso.url), ';')

/**
 * Centros con Primaria: los que declaran la etapa «Educació primària», más los centros específicos de educación especial
 * (los IES también declaran «Educació especial» pero son solo secundaria, así que se excluyen).
 */
const CON_PRIMARIA = (x) => /Educació primària/i.test(x.nomEtapa) || /^Centre (privat )?d'educació especial/i.test(x.tipusCentreNomCa)
/** esPublic=True → público; privado «concertat» (tipo del centro) → concertado; el resto de privados (incluye docentes extranjeros) → privado. */
const regimen = (x) => (x.esPublic === 'True' ? 'pub' : /concertat/i.test(x.tipusCentreNomCa) ? 'conc' : 'priv')

/** La fuente da solo el nombre propio: se antepone el tipo (en castellano, como el resto del catálogo) para que se reconozca el colegio. */
const nombreCentro = (x) => {
  const n = x.nom.replace(/\s+/g, ' ').trim()
  if (/^(CEIP|CEIPI|CEP|CEE|CC|CP|CPI|Col·legi|Colegio|Escola|Escuela|Centre|Centro|Institut|IES)\b/i.test(n) || /estranger/i.test(x.tipusCentreNomCa)) return n
  if (/educació especial/i.test(x.tipusCentreNomCa)) return `CEE ${n}`
  if (/^Col·legi d'educació primària$/i.test(x.tipusCentreNomCa)) return `CEP ${n}`
  if (/^Col·legi d'educació infantil i primària/i.test(x.tipusCentreNomCa)) return `CEIP ${n}`
  return `Colegio ${n}`
}

await escribirRegion({
  id: 'es-ib',
  nombre: 'Illes Balears',
  fuente: 'Govern de les Illes Balears · Dades Obertes · Directori de centres educatius de les Illes Balears',
  url: 'https://intranet.caib.es/opendatacataleg/dataset/e72cb8c4-c7a4-4da1-b9dc-db6a14830db0',
  licencia: 'Creative Commons Attribution (CC BY)',
  fecha: String(ficha.result.metadata_modified).slice(0, 10),
  centros: filas
    .filter((x) => CON_PRIMARIA(x) && x.codiOficial)
    .map((x) => ({
      prov: { id: '07', nombre: 'Illes Balears' },
      localidad: x.nomMunicipi,
      codigo: x.codiOficial,
      nombre: nombreCentro(x),
      regimen: regimen(x),
      cp: x.cp,
    })),
})
