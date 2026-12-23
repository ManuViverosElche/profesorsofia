/**
 * Comunitat Valenciana. Fuente: Generalitat Valenciana · Datos abiertos · «Centros docentes de la Comunitat Valenciana»
 * https://dadesobertes.gva.es/es/dataset/edu-centros  (CC BY 4.0)
 */
import { escribirRegion, leerTexto, parsearCsv, titulo } from './lib.mjs'

const API = 'https://dadesobertes.gva.es/api/3/action/package_show?id=edu-centros'
const ficha = await (await fetch(API)).json()
const recurso = ficha.result.resources.find((r) => r.format === 'CSV')
const filas = parsearCsv(await leerTexto(recurso.url), ';')

const REGIMEN = { 'PÚB.': 'pub', 'PRIV. CONC.': 'conc', 'PRIV.': 'priv' }
/** Centros donde puede haber alumnado de Primaria. */
const CON_PRIMARIA = /PRIMARIA|RURAL AGRUPADO|EDUCACIÓN ESPECIAL|EXTRANJERO/i

await escribirRegion({
  id: 'es-vc',
  nombre: 'Comunitat Valenciana',
  fuente: 'Generalitat Valenciana · Datos abiertos · Centros docentes de la Comunitat Valenciana',
  url: 'https://dadesobertes.gva.es/es/dataset/edu-centros',
  licencia: 'CC BY 4.0',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  centros: filas
    .filter((x) => CON_PRIMARIA.test(x.denominacion_generica_es) && REGIMEN[x.regimen])
    .map((x) => ({
      prov: { id: x.codigo.slice(0, 2), nombre: titulo(x.provincia.replace('/', ' / ')) },
      localidad: x.localidad,
      codigo: x.codigo,
      nombre: x.denominacion,
      regimen: REGIMEN[x.regimen],
      cp: x.codigo_postal,
    })),
})
