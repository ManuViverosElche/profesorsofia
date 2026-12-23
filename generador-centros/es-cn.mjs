/**
 * Canarias. Fuente: Gobierno de Canarias · Canarias Datos Abiertos · «Centros educativos de Canarias»
 * https://datos.canarias.es/catalogos/general/dataset/centros-educativos-de-canarias
 * Licencia: Aviso Legal del Gobierno de Canarias (reutilización comercial y no comercial con cita de la fuente; CC BY 4.0 según el aviso legal del portal)
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const API = 'https://datos.canarias.es/catalogos/general/api/3/action/package_show?id=centros-educativos-de-canarias'
const ficha = await (await fetch(API)).json()
const recurso = ficha.result.resources.find((r) => r.name === 'centros.csv')
const filas = parsearCsv(await leerTexto(recurso.url), ',')

/**
 * Tipos (DesEtapaCentro) con posible alumnado de Primaria: CEIP, CEP (Primaria), CEO (Infantil, Primaria y ESO),
 * CPEIP y CPEIPS (privados Infantil y Primaria [y Secundaria]), CEE/CPEE (Educación Especial) y centros docentes extranjeros (CPDEM/CPDEP).
 * Quedan fuera: IES, EEI/CPEI (solo infantil), CEPA/EOI/FP/música/danza/arte/residencias/unidades de adultos…
 */
const TIPOS = new Set(['CEIP', 'CEP', 'CEO', 'CPEIP', 'CPEIPS', 'CEE', 'CPEE', 'CPDEM', 'CPDEP'])
const PROVINCIA = { 'Las Palmas': '35', 'Santa Cruz de Tenerife': '38' }
/** Campo «Concierto»: «Con niveles concertados» → concertado (la fuente no detalla el nivel). «Sin niveles concertados» → privado. */
const REGIMEN = { Público: 'pub', 'Con niveles concertados': 'conc', 'Sin niveles concertados': 'priv' }

/** «CPDEM»/«CPDEP» (centro docente extranjero) no es sigla conocida en lib.mjs: se quita el prefijo y, si hace falta, se antepone «Colegio». */
const nombreCentro = (n) => {
  const m = n.match(/^(CPDEM|CPDEP)\s+(.+)$/i)
  if (!m) return n
  return /^(Colegio|Escuela|Lyc|.*(School|College))/i.test(m[2]) ? m[2] : `Colegio ${m[2]}`
}

await escribirRegion({
  id: 'es-cn',
  nombre: 'Canarias',
  fuente: 'Gobierno de Canarias · Canarias Datos Abiertos · Centros educativos de Canarias',
  url: 'https://datos.canarias.es/catalogos/general/dataset/centros-educativos-de-canarias',
  licencia: 'Aviso Legal del Gobierno de Canarias (reutilización con cita de la fuente)',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  centros: filas
    .filter((x) => TIPOS.has(x.DesEtapaCentro) && x.TipoCentro === 'Docente' && REGIMEN[x.Concierto] && PROVINCIA[x.Provincia])
    .map((x) => ({
      prov: { id: PROVINCIA[x.Provincia], nombre: x.Provincia },
      localidad: x.Municipio,
      codigo: x.Codigo,
      nombre: nombreCentro(x.Denominacion),
      regimen: REGIMEN[x.Concierto],
      cp: x.CodigoPostal,
    })),
})
