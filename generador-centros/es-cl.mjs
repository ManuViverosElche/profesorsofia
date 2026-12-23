/**
 * Castilla y León. Fuente: Junta de Castilla y León · Datos abiertos · «Directorio de Centros Docentes»
 * https://analisis.datosabiertos.jcyl.es/explore/dataset/directorio-de-centros-docentes/information/  (CC BY 4.0 ES)
 *
 * El directorio no trae las enseñanzas de cada centro, solo la denominación genérica; se filtra por ella.
 * Naturaleza PÚBLICO/PRIVADO + columna «concierto» (S/N): privado con concierto = concertado.
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const API = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets/directorio-de-centros-docentes'
const ficha = await (await fetch(API)).json()
const filas = parsearCsv(await leerTexto(`${API}/exports/csv?delimiter=%3B&lang=es`), ';')

const PROVINCIAS = {
  '05': 'Ávila', '09': 'Burgos', '24': 'León', '34': 'Palencia', '37': 'Salamanca',
  '40': 'Segovia', '42': 'Soria', '47': 'Valladolid', '49': 'Zamora',
}
/** Denominaciones genéricas con alumnado de Primaria (colegios, CRA, centros de obligatoria, privados con primaria, especial, extranjeros). */
const CON_PRIMARIA = /^(COLEGIO DE EDUCACION (INFANTIL Y )?PRIMARIA|COLEGIO DE EDUCACION ESPECIAL|CENTRO DE EDUCACI[OÓ]N OBLIGATORIA|CENTRO PRIVADO DE EDUCACION (INFANTIL,? ?PRIMARIA Y SECUNDARIA|INFANTIL Y PRIMARIA|PRIMARIA( Y SECUNDARIA)?|ESPECIAL)|CENTRO PRIVADO DOCENTE EXTRANJERO)/i
const PREFIJO = { CEIP: 'CEIP', CEP: 'CEP', CEO: 'CEO', CEE: 'CEE', CPrEE: 'CEE', Colegio: 'Colegio' }

const centros = []
for (const x of filas) {
  if (x.situacion !== 'ALTA' || !CON_PRIMARIA.test(x.denominacion_generica)) continue
  if (/DESIGN/i.test(x.denominacion_especifica)) continue // «School of Design»: centro extranjero sin Primaria
  const prov = x.c_prov.padStart(2, '0')
  if (!PROVINCIAS[prov]) continue
  const regimen = x.naturaleza === 'PÚBLICO' ? 'pub' : x.concierto === 'S' ? 'conc' : 'priv'
  const prefijo = PREFIJO[x.denominacion_generica_breve]
  const nombre = x.denominacion_especifica.trim()
  // No duplicar la sigla cuando el propio nombre ya la lleva («CRA Rosa Chacel», «CEO Camino de Santiago»).
  const lleva = /^(CRA|CEO|CEE|CEIP|CEP|COLEGIO|CPR)\b/i.test(nombre)
  centros.push({
    prov: { id: prov, nombre: PROVINCIAS[prov] },
    localidad: x.municipio,
    codigo: x.codigo.padStart(8, '0'),
    nombre: prefijo && !lleva ? `${prefijo} ${nombre}` : nombre,
    regimen,
    cp: x.c_postal,
  })
}

await escribirRegion({
  id: 'es-cl',
  nombre: 'Castilla y León',
  fuente: 'Junta de Castilla y León · Datos abiertos · Directorio de Centros Docentes',
  url: 'https://analisis.datosabiertos.jcyl.es/explore/dataset/directorio-de-centros-docentes/information/',
  licencia: 'CC BY 4.0 ES',
  fecha: String(ficha.metas?.default?.data_processed ?? ficha.metas?.default?.modified ?? '').slice(0, 10),
  centros,
})
