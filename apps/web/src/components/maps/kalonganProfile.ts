import type { Feature, Position } from 'geojson'

export function dusunName(feature: Feature) {
  const name = feature.properties?.['NAMA DUSUN']
  return typeof name === 'string' && name !== 'PERHUTANI' && name !== 'PTPN' ? name : undefined
}

function ringContains(ring: Position[], [x, y]: Position) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]
    const [bx, by] = ring[i]
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax)
    if (Math.abs(cross) < 1e-14 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx) && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return true
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside
  }
  return inside
}

export function containsFacility(boundary: Feature, facility: Feature) {
  if (facility.geometry?.type !== 'Point') return false
  const point = facility.geometry.coordinates
  const geometry = boundary.geometry
  const polygons = geometry?.type === 'MultiPolygon' ? geometry.coordinates : geometry?.type === 'Polygon' ? [geometry.coordinates] : []
  return polygons.some(([outer, ...holes]) => outer && ringContains(outer, point) && !holes.some((hole) => ringContains(hole, point)))
}
