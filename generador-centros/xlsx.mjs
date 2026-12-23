/** Lector mínimo de .xlsx (primera hoja) sin dependencias: ZIP con zlib + XML con expresiones regulares. Solo para tablas sencillas. */
import { inflateRawSync } from 'node:zlib'

function entradas(buf) {
  let eocd = buf.length - 22
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--
  if (eocd < 0) throw new Error('No es un ZIP/XLSX válido')
  const n = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const mapa = new Map()
  for (let i = 0; i < n; i++) {
    const metodo = buf.readUInt16LE(p + 10)
    const tam = buf.readUInt32LE(p + 20)
    const nombreLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), comLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const nombre = buf.toString('utf8', p + 46, p + 46 + nombreLen)
    const dataIni = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const datos = buf.subarray(dataIni, dataIni + tam)
    mapa.set(nombre, () => (metodo === 0 ? datos : inflateRawSync(datos)).toString('utf8'))
    p += 46 + nombreLen + extraLen + comLen
  }
  return mapa
}

const decodificar = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&')

const colNum = (ref) => ref.replace(/\d+/g, '').split('').reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

/** Devuelve las filas de la primera hoja como objetos según la primera fila (cabecera). */
export function leerXlsx(buf) {
  const z = entradas(buf)
  const compartidas = z.has('xl/sharedStrings.xml')
    ? [...z.get('xl/sharedStrings.xml')().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
        decodificar([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
      )
    : []
  const hoja = z.get('xl/worksheets/sheet1.xml')
  if (!hoja) throw new Error('El XLSX no tiene hoja 1')
  const filas = []
  for (const f of hoja().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const fila = []
    for (const c of f[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /r="([A-Z]+\d+)"/.exec(c[1])?.[1]
      const tipo = /t="(\w+)"/.exec(c[1])?.[1]
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1]
      const inl = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/.exec(c[2] ?? '')?.[1]
      let valor = ''
      if (tipo === 's' && v !== undefined) valor = compartidas[+v] ?? ''
      else if (tipo === 'inlineStr') valor = decodificar(inl ?? '')
      else if (v !== undefined) valor = decodificar(v)
      if (ref) fila[colNum(ref)] = valor.trim()
    }
    filas.push(fila)
  }
  const cab = (filas.shift() ?? []).map((x) => (x ?? '').trim())
  return filas.filter((f) => f.some((x) => x)).map((f) => Object.fromEntries(cab.map((k, i) => [k, f[i] ?? ''])))
}
