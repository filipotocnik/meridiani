import { geoDistance, geoPath, geoProjection, geoRotation } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiLineString, MultiPolygon, Position } from 'geojson';
import type { Map as Globe } from 'maplibre-gl';

const DEGREES = 180 / Math.PI;

// Mercatorjeve ploščice se končajo pri 85,05°.
// Polarne obrise projiciramo neposredno na vidno stran iste krogle.
function globeProjection(map: Globe) {
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  const center = map.getCenter().toArray();
  const rotation: [number, number] = [-center[0], -center[1]];
  const origin = map.project(center);
  // Ko je točka zunaj krogle, jo unproject postavi na obzorje.
  const horizon = geoDistance(center, map.unproject([width * 1000, height / 2]).toArray());
  const cosHorizon = Math.cos(horizon);
  const perspective = (longitude: number, latitude: number): [number, number] => {
    const cosLat = Math.cos(latitude);
    const depth = 1 - cosHorizon * cosLat * Math.cos(longitude);
    return [cosLat * Math.sin(longitude) / depth, Math.sin(latitude) / depth];
  };
  const angle = horizon / 2;
  const reference = geoRotation(rotation).invert([angle * DEGREES, 0]);
  const scale = origin.dist(map.project(reference)) / perspective(angle, 0)[0];
  return geoProjection(perspective)
    .rotate(rotation).angle(map.getBearing()).translate([origin.x, origin.y]).scale(scale)
    .clipAngle(horizon * DEGREES).clipExtent([[0, 0], [width, height]]);
}

// Ne obrišemo šivov na ±180°, na tečaju ali na stiku obeh delov.
function boundaryOf(rings: Position[][], capLatitude: number): MultiLineString {
  const lines: Position[][] = [];
  for (const ring of rings) {
    let line: Position[] = [];
    for (let i = 1; i < ring.length; i++) {
      const start = ring[i - 1];
      const end = ring[i];
      const seam = Math.abs(start[0]) === 180 && Math.abs(end[0]) === 180;
      const parallel = Math.abs(start[1]);
      if (seam || (start[1] === end[1] && (parallel === 90 || parallel === capLatitude))) {
        line = [];
      } else {
        if (!line.length) {
          line.push(start);
          lines.push(line);
        }
        line.push(end);
      }
    }
  }
  return { type: 'MultiLineString', coordinates: lines };
}

function polygonsOf(geometry?: Geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  return geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
}

export function attachPolarOverlay(map: Globe, data: FeatureCollection | Feature, answerColor: string, className: string) {
  const highlighted = data.type === 'Feature';
  const features = highlighted ? [data] : data.features;
  const tiles: FeatureCollection = { type: 'FeatureCollection', features: [] };
  const caps = features.flatMap(({ geometry, properties }) => {
    // /geojson vrne [del na ploščicah, del ob tečaju]. Običajen poligon lahko izrišemo v celoti.
    const [main, cap] = geometry.type === 'GeometryCollection' ? geometry.geometries : [undefined, geometry];
    if (main) {
      tiles.features.push({ type: 'Feature', properties, geometry: main });
      if (highlighted) tiles.features.push({
        type: 'Feature', properties, geometry: boundaryOf(polygonsOf(main).flat(), properties?.capLatitude),
      });
    }
    const polygons = polygonsOf(cap).filter(polygon => polygon.length);
    if (!polygons.length) return [];
    // d3 na krogli potrebuje zunanje obroče v smeri urnega kazalca (obratno kot GeoJSON).
    const area: MultiPolygon = {
      type: 'MultiPolygon', coordinates: polygons.map(polygon => polygon.map(ring => [...ring].reverse())),
    };
    return [{
      area, boundary: highlighted ? boundaryOf(polygons.flat(), properties?.capLatitude) : null,
      color: properties?.fill ?? answerColor,
    }];
  });
  map.addSource('polar-areas', {
    type: 'geojson', data: tiles,
    attribution: 'Prirejeno po <a href="https://doi.org/10.14284/542">VLIZ, Global Oceans and Seas v1</a> '
      + '(<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)',
  });
  map.addLayer({
    id: 'polar-areas', type: 'fill', source: 'polar-areas', filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': highlighted ? answerColor : ['get', 'fill'], 'fill-opacity': highlighted ? 0.72 : 0.35, 'fill-antialias': false },
  }, 'answer-fill');
  if (highlighted) map.addLayer({
    id: 'polar-outline', type: 'line', source: 'polar-areas', filter: ['==', ['geometry-type'], 'LineString'],
    paint: { 'line-color': answerColor, 'line-width': 2 },
  }, 'answer-fill');
  const canvas = document.createElement('canvas');
  canvas.className = className;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  map.getCanvas().after(canvas);

  const draw = () => {
    const base = map.getCanvas();
    if (!base.clientWidth || !base.clientHeight) return;
    if (canvas.width !== base.width) canvas.width = base.width;
    if (canvas.height !== base.height) canvas.height = base.height;
    ctx.setTransform(canvas.width / base.clientWidth, 0, 0, canvas.height / base.clientHeight, 0, 0);
    ctx.clearRect(0, 0, base.clientWidth, base.clientHeight);
    if (!caps.length) return;
    const path = geoPath(globeProjection(map), ctx);
    for (const { area, boundary, color } of caps) {
      ctx.beginPath();
      path(area);
      ctx.fillStyle = highlighted ? answerColor : color;
      ctx.globalAlpha = highlighted ? 0.72 : 0.35;
      ctx.fill();
      if (boundary) {
        ctx.beginPath();
        path(boundary);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = answerColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  };
  draw();
  map.on('move', draw);
  map.on('resize', draw);
  return () => {
    map.off('move', draw);
    map.off('resize', draw);
    canvas.remove();
    if (map.getLayer('polar-outline')) map.removeLayer('polar-outline');
    if (map.getLayer('polar-areas')) map.removeLayer('polar-areas');
    if (map.getSource('polar-areas')) map.removeSource('polar-areas');
  };
}
