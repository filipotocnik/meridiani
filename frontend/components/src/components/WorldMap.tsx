import React, { useEffect, useLayoutEffect, useMemo, useRef, useImperativeHandle } from 'react';
import {
  Map as MapGL,
  NavigationControl,
  Marker,
  Popup,
  LngLatBounds,
  type GeoJSONSource,
  type Point,
  type ExpressionSpecification,
  type FilterSpecification,
  type LayerSpecification,
  LngLat,
  type LngLatLike,
  type LngLatBoundsLike,
} from 'maplibre-gl';
import { answerConnector, EMPTY_ANSWER } from './answerConnector';
import { attachPolarOverlay } from './polarOverlay';
import styles from './WorldMap.module.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry, Position } from 'geojson';

const REGION_BOUNDS = {
  europe: [[-25, 34], [44, 71]],
  africa: [[-26, -36], [58, 38]],
  asia: [[27, -11], [179, 76]],
  north_america: [[-168, 7], [-12, 80]],
  south_america: [[-82, -56], [-34, 13]],
  oceania: [[110, -49], [205, 20]],
  // Tečaja nimata skupnega izreza. Pogled izbere način igre.
  polar_areas: undefined,
} satisfies Record<string, LngLatBoundsLike | undefined>;

export type MapRegion = keyof typeof REGION_BOUNDS;

const NOTHING_FILTER: FilterSpecification = ['==', ['get', 'country'], ''];

const DEFAULT_REGION = 'europe';
// Države izbrane regije; MapLibre seznam v lastnostih lahko shrani kot niz, zato ga primerjamo kot JSON
const regionFilter = (region: MapRegion): FilterSpecification =>
  ['in', `"${region}"`, ['to-string', ['get', 'regions']]];

const COUNTRY_FILL_COLOR: ExpressionSpecification = [
  'match', ['get', 'colorIndex'],
  1, '#4bd472',
  2, '#da0468',
  3, '#d22a04',
  4, '#3807dc',
  5, '#d89206',
  6, '#009eaa',
  7, '#9062bd',
  'transparent',
];
const COUNTRY_OUTLINE_COLOR = '#f5f5f5';

const ANSWER_COLOR = '#901457';

type PolarView = 'africa' | 'north' | 'south' | Geometry;

const focusPolarView = (map: MapGL, view: PolarView) => {
  if (typeof view !== 'string') {
    const positions = positionsOf(view);
    if (!positions.length) return;
    const bounds = boundsForPositions(positions);
    const padding = 48;
    if (bounds.getEast() - bounds.getWest() < 180) {
      map.fitBounds(bounds, { padding, maxZoom: 9, animate: false });
      return;
    }

    // Območje okoli tečaja uokvirimo po razdalji do njegovega najbolj oddaljenega roba.
    const north = bounds.getCenter().lat > 0;
    const pole = new LngLat(0, north ? 90 : -90);
    const radius = pole.distanceTo(north ? bounds.getSouthWest() : bounds.getNorthEast());
    const { clientWidth, clientHeight } = map.getCanvas();
    const diameter = Math.max(1, Math.min(clientWidth, clientHeight) - 2 * padding);
    const halfFov = map.getVerticalFieldOfView() * Math.PI / 360;
    const altitude = radius * clientHeight / (diameter * Math.tan(halfFov));
    map.jumpTo(map.calculateCameraOptionsFromTo(pole, altitude, pole));
    return;
  }
  if (view === 'africa') {
    map.fitBounds(REGION_BOUNDS.africa, { padding: 20, duration: 600 });
    return;
  }
  const { clientWidth, clientHeight } = map.getCanvas();
  map.easeTo({
    center: view === 'north' ? [-40, 78] : [160, -78],
    zoom: Math.max(0, Math.log2(Math.min(clientWidth, clientHeight) / 480)),
    duration: 600,
  });
};

// Vatikan je tudi pri največji povečavi manjši od piksla, zato ga za prikaz zamenja krog
const VATICAN_CENTER: Position = [12.4534, 41.9033];
const VATICAN_RADIUS_KM = 0.5;

const signedRingArea = (ring: Position[]) =>
  ring.reduce((sum, [lng, lat], index) => {
    const [nextLng, nextLat] = ring[(index + 1) % ring.length];
    return sum + lng * nextLat - nextLng * lat;
  }, 0) / 2;

const vaticanRing = (): Position[] => {
  const [lng, lat] = VATICAN_CENTER;
  const latRadius = VATICAN_RADIUS_KM / 111.32;
  const lngRadius = latRadius / Math.cos((lat * Math.PI) / 180);
  const ring = Array.from({ length: 32 }, (_, index): Position => {
    const angle = (index / 32) * 2 * Math.PI;
    return [lng + lngRadius * Math.cos(angle), lat + latRadius * Math.sin(angle)];
  });
  return [...ring, ring[0]];
};

const isNearVatican = (ring: Position[]) =>
  ring.every(([lng, lat]) => Math.abs(lng - VATICAN_CENTER[0]) < 0.01 && Math.abs(lat - VATICAN_CENTER[1]) < 0.01);

// Krog nadomesti Vatikan in luknjo zanj v Italiji, da se državi ne prekrivata
const withVisibleVatican = (
  geojson: FeatureCollection<Geometry, GeoJsonProperties>,
): FeatureCollection<Geometry, GeoJsonProperties> => {
  const ring = vaticanRing();

  return {
    ...geojson,
    features: geojson.features.map((feature) => {
      const country = feature.properties?.country;
      if (country === 'Vatican') {
        return { ...feature, geometry: { type: 'Polygon', coordinates: [ring] } };
      }
      if (country !== 'Italy' || feature.geometry.type !== 'MultiPolygon') {
        return feature;
      }

      // Luknja mora ohraniti smer obrisa, sicer jo MapLibre nariše kot nov poligon
      const coordinates = feature.geometry.coordinates.map((polygon) =>
        polygon.map((hole, index) => {
          if (index === 0 || !isNearVatican(hole)) return hole;
          return Math.sign(signedRingArea(hole)) === Math.sign(signedRingArea(ring)) ? ring : [...ring].reverse();
        }),
      );
      return { ...feature, geometry: { ...feature.geometry, coordinates } };
    }),
  };
};

export interface WorldMapRefHandle {
  remove: (r: Marker | Popup) => void;
  addMarker: (lngLat: LngLat) => Marker | null;
  addPopup: (lngLat: LngLat, content: string) => Popup | null;
  clear: () => void;
  setSelectedCountries: (countries: readonly string[] | null) => void;
  setAnswerCountries: (countries: readonly string[] | null, miss?: { guess: LngLatLike; target: LngLatLike }) => void;
  highlightCountry: (country: string | null) => void;
  showAnswerGeometry: (geometry: Geometry, guess: Pick<LngLat, 'lng' | 'lat'>, labelPoint: LngLat) => void;
  addAnswerPopup: (
    lngLat: LngLat,
    locationName: string,
    fact: string,
    distance: string,
    distanceTier: 'good' | 'medium' | 'far',
  ) => Popup | null;
}

export type WorldMapClickEvent = {
  country?: string;
  city?: string;
  point: Point;
  lngLat: LngLat;
};

export type MapTheme = 'light' | 'dark';

export type WorldMapDisplay = {
  country?: boolean;
  city?: boolean;
  navigation?: boolean;
};

type MapProps = {
  display?: WorldMapDisplay;
  geojson: FeatureCollection<Geometry, GeoJsonProperties>;
  // Obarvane so samo države te regije (properties.regions), ostale imajo le obris. Privzeto europe.
  region?: MapRegion;
  // Prikazani pojem je namig v Ugani pojem ali rešitev v Poišči pojem.
  polarOverlay?: FeatureCollection | Feature;
  polarView?: PolarView;
  // Barve podlage zemljevida, privzeto light
  theme?: MapTheme;

  onLoaded?: () => void;
  onClick?: (data: WorldMapClickEvent) => void;
};

export type WorldMapProps = MapProps &
  Omit<React.ComponentProps<'div'>, keyof MapProps | 'ref'> & {
    ref?: React.Ref<WorldMapRefHandle>;
  };

const updateSymbolVisibility = (map: MapGL, layer: LayerSpecification) => {
  const id = layer.id;

  const shouldHide =
    layer.type === 'symbol' ||
    /^(road|tunnel|bridge|building|aeroway)/.test(id) ||
    /park|protected|national/i.test(id) ||
    (layer.type === 'line' && layer['source-layer'] === 'boundary') ||
    [
      'landcover_grass',
      'landcover_ice',
      'landcover_wetland',
      'landcover_sand',
      'landuse_pitch',
      'landuse_track',
      'landuse_cemetery',
      'landuse_hospital',
      'landuse_school',
    ].includes(id);

  if (shouldHide) {
    map.setLayoutProperty(id, 'visibility', 'none');
  }
};

type PaintProperty = Parameters<MapGL['setPaintProperty']>[1];
type PaintValue = Parameters<MapGL['setPaintProperty']>[2];

const DARK_BASE_COLORS: Record<string, [PaintProperty, string]> = {
  background: ['background-color', '#1b2335'],
  water: ['fill-color', '#0f2a44'],
};
const LIGHT_WATER_COLOR = '#b9ddf0bf';
const DARK_LAND_OPACITY = 0.12;

// Prvotne vrednosti stila, da jih ob vrnitvi v svetli način obnovimo
const originalPaint = new WeakMap<MapGL, Map<string, PaintValue>>();

const setThemedPaint = (
  map: MapGL,
  layerId: string,
  property: PaintProperty,
  darkValue: PaintValue,
  theme: MapTheme,
) => {
  const originals = originalPaint.get(map) ?? new Map<string, PaintValue>();
  originalPaint.set(map, originals);
  const key = `${layerId}|${property}`;
  if (!originals.has(key)) originals.set(key, map.getPaintProperty(layerId, property));
  map.setPaintProperty(layerId, property, theme === 'dark' ? darkValue : originals.get(key));
};

const applyMapTheme = (map: MapGL, theme: MapTheme) => {
  map.getStyle().layers.forEach((layer) => {
    const darkColor = DARK_BASE_COLORS[layer.id];
    if (darkColor) {
      setThemedPaint(map, layer.id, darkColor[0], darkColor[1], theme);
    } else if (layer.type === 'fill' && /^(landcover|landuse)/.test(layer.id)) {
      setThemedPaint(map, layer.id, 'fill-opacity', DARK_LAND_OPACITY, theme);
    } else if (layer.type === 'line' && layer.id.startsWith('waterway')) {
      setThemedPaint(map, layer.id, 'line-color', DARK_BASE_COLORS.water[1], theme);
    }
  });

  if (map.getLayer('water') && theme === 'light') {
    map.setPaintProperty('water', 'fill-color', LIGHT_WATER_COLOR);
  }
};

// Med Fidžijem in Samoo je krajša pot čez 180. poldnevnik kot čez začetnega.
const boundsForPositions = (positions: Position[]) => {
  const bounds = new LngLatBounds();
  const pacific = new LngLatBounds();
  for (const [lng, lat] of positions) {
    bounds.extend([lng, lat]);
    pacific.extend([lng < 0 ? lng + 360 : lng, lat]);
  }
  const span = bounds.getEast() - bounds.getWest();
  return span > 180 && pacific.getEast() - pacific.getWest() < span ? pacific : bounds;
};

// Samo največji del države, da čezmorska ozemlja (npr. Francije) ne odmaknejo pogleda iz Evrope
const countryBounds = (feature: Feature<Geometry, GeoJsonProperties>): LngLatBounds | null => {
  const { geometry } = feature;
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') {
    return null;
  }

  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const mainland = polygons.reduce((largest, polygon) =>
    Math.abs(signedRingArea(polygon[0])) > Math.abs(signedRingArea(largest[0])) ? polygon : largest,
  );

  return boundsForPositions(mainland[0]);
};

const positionsOf = (geometry: Geometry): Position[] => {
  switch (geometry.type) {
    case 'Point': return [geometry.coordinates];
    case 'MultiPoint':
    case 'LineString': return geometry.coordinates;
    case 'MultiLineString':
    case 'Polygon': return geometry.coordinates.flat();
    case 'MultiPolygon': return geometry.coordinates.flat(2);
    case 'GeometryCollection': return geometry.geometries.flatMap(positionsOf);
  }
};

const setCountryOverlay = (map: MapGL, role: 'selected' | 'answer', countries: readonly string[] | null) => {
  if (!map.getLayer(`${role}-country-fill`)) return;
  const filter: FilterSpecification = countries?.length
    ? ['in', ['get', 'country'], ['literal', [...countries]]]
    : NOTHING_FILTER;
  map.setFilter(`${role}-country-fill`, filter);
  map.setFilter(`${role}-country-line`, filter);
};

const createMap = (
  container: HTMLDivElement,
  { display, geojson, region = DEFAULT_REGION }: MapProps,
): MapGL => {
  const map = new MapGL({
    container,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    bounds: REGION_BOUNDS[region],
    fitBoundsOptions: { padding: 20 },
    minZoom: 0,
    maxZoom: 15,
    dragPan: true,
    scrollZoom: true,
    boxZoom: false,
    doubleClickZoom: false,
    keyboard: false,
    touchZoomRotate: false,
    dragRotate: false,
  });

  map.once('style.load', () => {
    map.setProjection({ type: 'globe' });
  });

  if (display?.navigation) {
    map.addControl(new NavigationControl(), 'top-right');
  }

  map.once('load', () => {
    map.getStyle().layers.forEach((layer) => {
      if (layer.type === 'symbol') {
        const isCityLayer = layer.id.includes('city');
        const isCountryLayer = layer.id.includes('country');

        if (isCityLayer || isCountryLayer) {
          map.setLayoutProperty(layer.id, 'text-font', ['Open Sans Regular', 'Arial Unicode MS Regular']);
        }
      }

      updateSymbolVisibility(map, layer);
    });

    map.addSource('data', {
      type: 'geojson',
      data: geojson,
      attribution: '<a href="https://www.naturalearthdata.com/">Natural Earth</a>',
    });

    map.addLayer({
      id: 'data-layer',
      type: 'fill',
      source: 'data',
      filter: regionFilter(region),
      paint: {
        'fill-color': COUNTRY_FILL_COLOR,
        'fill-opacity': 0.38,
      },
    }, 'water');

    map.addLayer({
      id: 'country-outlines',
      type: 'line',
      source: 'data',
      paint: {
        'line-color': COUNTRY_OUTLINE_COLOR,
        'line-width': 1.7,
        'line-opacity': 0.85,
      },
    });

    map.addLayer({
      id: 'highlight-fill',
      type: 'fill',
      source: 'data',
      filter: NOTHING_FILTER,
      paint: {
        'fill-color': COUNTRY_FILL_COLOR,
        'fill-opacity': 0.73,
      },
    });

    map.addLayer({
      id: 'highlight-line',
      type: 'line',
      source: 'data',
      filter: NOTHING_FILTER,
      paint: {
        'line-color': COUNTRY_OUTLINE_COLOR,
        'line-width': 3.7,
        'line-opacity': 0.95,
      },
    });

    map.addLayer({
      id: 'selected-country-fill',
      type: 'fill',
      source: 'data',
      filter: NOTHING_FILTER,
      paint: { 'fill-color': '#4784ed', 'fill-opacity': 0.85 },
    });
    map.addLayer({
      id: 'selected-country-line',
      type: 'line',
      source: 'data',
      filter: NOTHING_FILTER,
      paint: { 'line-color': '#123c83', 'line-width': 3 },
    });

    map.addLayer({
      id: 'answer-country-fill',
      type: 'fill',
      source: 'data',
      filter: NOTHING_FILTER,
      paint: { 'fill-color': '#ffd740', 'fill-opacity': 0.85 },
    });
    map.addLayer({
      id: 'answer-country-line',
      type: 'line',
      source: 'data',
      filter: NOTHING_FILTER,
      paint: { 'line-color': '#493000', 'line-width': 3 },
    });

    map.addSource('answer', {
      type: 'geojson', data: EMPTY_ANSWER,
      attribution: 'Prirejeno po <a href="https://doi.org/10.14284/323">VLIZ, IHO v3</a>, '
        + '<a href="https://doi.org/10.48601/earthenv-t9k2-1407">GMBA v2</a> (<a href="https://doi.org/10.1038/s41597-022-01256-y">Snethlage idr., 2022</a>), '
        + '<a href="https://podatki.gov.si/dataset/register-prostorskih-enot">GURS, RPE</a>, '
        + 'DRSV (<a href="https://podatki.gov.si/dataset/hidrografija1">Hidrografija</a>, '
        + '<a href="https://podatki.gov.si/dataset/vodna-telesa-povrsinskih-voda">Vodna telesa</a>) '
        + 'in <a href="https://doi.org/10.1038/s41597-019-0300-6">RiverATLAS, Linke idr.</a> '
        + '(<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>); '
        + '<a href="https://github.com/fraxen/tectonicplates">PB2002, Bird / Nordpil</a> (<a href="https://opendatacommons.org/licenses/by/1-0/">ODC-By</a>)',
    });
    map.addLayer({
      id: 'answer-fill', type: 'fill', source: 'answer',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': ANSWER_COLOR, 'fill-opacity': 0.55 },
    });
    map.addSource('answer-connector', { type: 'geojson', data: EMPTY_ANSWER });
    map.addLayer({
      id: 'answer-connector', type: 'line', source: 'answer-connector',
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': ANSWER_COLOR, 'line-width': 2.5, 'line-dasharray': [0.1, 1.8] },
    });
    map.addLayer({
      id: 'answer-line', type: 'line', source: 'answer',
      filter: ['!=', ['geometry-type'], 'Point'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ANSWER_COLOR, 'line-width': 4 },
    });
    map.addLayer({
      id: 'answer-point', type: 'circle', source: 'answer',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-color': ANSWER_COLOR, 'circle-radius': 8, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' },
    });
  });

  return map;
};

const WorldMap = ({ ref, ...props }: WorldMapProps) => {
  const { display, geojson, region = DEFAULT_REGION, polarOverlay, polarView, theme = 'light', onClick, onLoaded, ...rest } = props;
  const displayGeojson = useMemo(() => withVisibleVatican(geojson), [geojson]);

  const mapContainer = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<MapGL>(null);
  const markers = useRef<Marker[]>([]);
  const popups = useRef<Popup[]>([]);
  const latestProps = useRef({ onClick, onLoaded, region, display, geojson: displayGeojson });

  useEffect(() => {
    latestProps.current = { onClick, onLoaded, region, display, geojson: displayGeojson };
  }, [onClick, onLoaded, region, display, displayGeojson]);

  useLayoutEffect(() => {
    if (mapContainer.current && !mapInstance.current) {
      const instance = createMap(mapContainer.current, latestProps.current);

      instance.on('idle', () => latestProps.current.onLoaded?.());
      instance.on('click', (event) => {
        if (latestProps.current.region === 'polar_areas' && instance.project(event.lngLat).dist(event.point) > 1) return;
        const relevantFeatures = instance.queryRenderedFeatures(event.point, { layers: ['data-layer'] });
        const clickedFeature =
          relevantFeatures.find((feature) => 'city' in feature.properties && 'country' in feature.properties) ??
          relevantFeatures.find((feature) => 'city' in feature.properties || 'country' in feature.properties);

        latestProps.current.onClick?.({
          lngLat: event.lngLat.wrap(),
          point: event.point,
          city: clickedFeature?.properties.city,
          country: clickedFeature?.properties.country,
        });
      });

      mapInstance.current = instance;
    }

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  useLayoutEffect(() => {
    const map = mapInstance.current;
    if (!map) return;
    const polar = region === 'polar_areas';
    const bounds = REGION_BOUNDS[region];
    const maxPitch = map.getMaxPitch();
    const applyRegion = () => {
      if (polar) {
        // Tudi pri povečavi ostanemo na globusu in ga gledamo pravokotno.
        map.setProjection({ type: 'vertical-perspective' });
        map.setMaxPitch(0);
      }
      map.setFilter('data-layer', regionFilter(region));
      if (bounds) map.fitBounds(bounds, { padding: 20, duration: 500 });
    };
    if (map.getLayer('data-layer')) applyRegion();
    else map.once('load', applyRegion);
    return () => {
      map.off('load', applyRegion);
      if (polar && mapInstance.current === map) {
        map.setProjection({ type: 'globe' });
        map.setMaxPitch(maxPitch);
      }
    };
  }, [region]);

  useLayoutEffect(() => {
    const map = mapInstance.current;
    if (!map || (!polarView && !polarOverlay)) return;
    let remove: (() => void) | undefined;
    const apply = () => {
      if (polarView) focusPolarView(map, polarView);
      if (polarOverlay) remove = attachPolarOverlay(map, polarOverlay, ANSWER_COLOR, styles.polarOverlay);
    };
    if (map.getLayer('answer-fill')) apply();
    else map.once('load', apply);
    return () => {
      map.off('load', apply);
      remove?.();
    };
  }, [polarView, polarOverlay]);

  useEffect(() => {
    const map = mapInstance.current;
    if (!map) return;
    const applyTheme = () => applyMapTheme(map, theme);
    if (map.getLayer('data-layer')) applyTheme();
    else map.once('load', applyTheme);
    return () => {
      map.off('load', applyTheme);
    };
  }, [theme]);

  useImperativeHandle(
    ref,
    () => ({
      remove: (element) => {
        if (element instanceof Marker) {
          markers.current = markers.current.filter((marker) => marker !== element);
        } else if (element instanceof Popup) {
          popups.current = popups.current.filter((popup) => popup !== element);
        }
        element.remove();
      },
      clear: () => {
        markers.current.forEach((marker) => marker.remove());
        popups.current.forEach((popup) => popup.remove());
        markers.current = [];
        popups.current = [];

        const map = mapInstance.current;

        void map?.getSource<GeoJSONSource>('answer')?.setData(EMPTY_ANSWER);
        void map?.getSource<GeoJSONSource>('answer-connector')?.setData(EMPTY_ANSWER);

        if (map?.getLayer('highlight-fill')) {
          map.setFilter('highlight-fill', NOTHING_FILTER);
          map.setFilter('highlight-line', NOTHING_FILTER);
        }

        if (map) {
          setCountryOverlay(map, 'selected', null);
          setCountryOverlay(map, 'answer', null);
          const bounds = REGION_BOUNDS[region];
          if (bounds) map.fitBounds(bounds, { padding: 20, duration: 650 });
        }
      },
      setSelectedCountries: (countries) => {
        const map = mapInstance.current;
        if (map) setCountryOverlay(map, 'selected', countries);
      },
      setAnswerCountries: (countries, miss) => {
        const map = mapInstance.current;
        if (!map) return;
        setCountryOverlay(map, 'answer', countries);
        if (!countries?.length || !miss) return;

        const view = map.getBounds();
        if (view.contains(miss.guess) && view.contains(miss.target)) return;

        const bounds = boundsForPositions([LngLat.convert(miss.guess).toArray(), LngLat.convert(miss.target).toArray()]);
        map.fitBounds(bounds, { padding: 48, maxZoom: map.getZoom(), duration: 650 });
      },
      showAnswerGeometry: (geometry, guess, labelPoint) => {
        const map = mapInstance.current;
        if (!map) return;
        void map.getSource<GeoJSONSource>('answer')?.setData(geometry);
        void map.getSource<GeoJSONSource>('answer-connector')?.setData(answerConnector(guess, labelPoint));
        const bounds = boundsForPositions([[guess.lng, guess.lat], ...positionsOf(geometry)]);
        const maxZoom = geometry.type === 'Polygon' || geometry.type === 'MultiPolygon' ? 15 : 8;
        map.fitBounds(bounds, { padding: 48, maxZoom, duration: 650 });
      },
      addAnswerPopup: (lngLat, locationName, fact, distance, distanceTier) => {
        const map = mapInstance.current;
        if (!map) return null;

        const card = document.createElement('div');
        card.className = styles.answerPopup;

        const header = document.createElement('div');
        header.className = styles.answerPopupHeader;

        const titleGroup = document.createElement('div');
        titleGroup.className = styles.answerPopupTitleGroup;

        const dot = document.createElement('span');
        dot.className = styles.answerPopupDot;
        dot.style.backgroundColor = ANSWER_COLOR;

        const title = document.createElement('strong');
        title.className = styles.answerPopupTitle;
        title.textContent = locationName;

        titleGroup.append(dot, title);

        const distanceLabel = document.createElement('span');
        distanceLabel.className = `${styles.answerPopupDistance} ${styles[`answerPopupDistance_${distanceTier}`]}`;
        distanceLabel.textContent = distance;

        header.append(titleGroup, distanceLabel);

        const eyebrow = document.createElement('div');
        eyebrow.className = styles.answerPopupEyebrow;
        eyebrow.textContent = 'ALI VEŠ?';

        const factText = document.createElement('p');
        factText.className = styles.answerPopupFact;
        factText.textContent = fact;

        card.append(header, eyebrow, factText);

        const popup = new Popup({
          closeButton: false,
          closeOnClick: false,
          closeOnMove: false,
          offset: 14,
          maxWidth: '340px',
          className: styles.answerPopupRoot,
        })
          .setLngLat(lngLat)
          .setDOMContent(card)
          .addTo(map);

        popups.current.push(popup);
        return popup;
      },
      highlightCountry: (country) => {
        const map = mapInstance.current;
        if (!map?.getLayer('highlight-fill')) return;

        const filter: FilterSpecification = country
          ? ['==', ['get', 'country'], country]
          : NOTHING_FILTER;

        map.setFilter('highlight-fill', filter);
        map.setFilter('highlight-line', filter);

        const feature = latestProps.current.geojson.features.find((f) => f.properties?.country === country);
        const bounds = feature && countryBounds(feature);
        if (bounds) {
          // Tudi otoške države in mikrodržave morajo biti dovolj velike, da se vidi označeni obris.
          map.fitBounds(bounds, { padding: 48, maxZoom: 9, duration: 600 });
        }
      },
      addPopup: (lngLat, content) => {
        if (!mapInstance.current) {
          return null;
        }

        const popup = new Popup({ closeButton: false, closeOnClick: false, closeOnMove: false })
          .setLngLat(lngLat)
          .setText(content)
          .addTo(mapInstance.current);

        const popupElement = popup.getElement();
        popupElement.addEventListener('mouseenter', () => {
          popupElement.style.zIndex = '10';
        });
        popupElement.addEventListener('mouseleave', () => {
          popupElement.style.zIndex = '';
        });

        popups.current.push(popup);
        return popup;
      },
      addMarker: (lngLat) => {
        if (!mapInstance.current) {
          return null;
        }

        const marker = new Marker().setLngLat(lngLat).addTo(mapInstance.current);
        markers.current.push(marker);
        return marker;
      },
    }),
    [region],
  );

  return <div {...rest} ref={mapContainer} />;
};

export default WorldMap;
