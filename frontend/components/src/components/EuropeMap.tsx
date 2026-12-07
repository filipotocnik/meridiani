import React, { useEffect, useMemo, useRef, useImperativeHandle } from 'react';
import {
  Map as MapGL,
  NavigationControl,
  Marker,
  Popup,
  LngLatBounds,
  type GeoJSONSource,
  type Point,
  type FilterSpecification,
  type LayerSpecification,
  type LngLat,
  type ExpressionSpecification,
} from 'maplibre-gl';
import styles from './EuropeMap.module.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry, Position } from 'geojson';

const INITIAL_VIEW = {
  center: [4, 52.5] as [number, number],
  zoom: 3.6,
};
const NOTHING_FILTER: FilterSpecification = ['==', ['get', 'country'], ''];

const DEFAULT_REGION = 'europe';
// Države izbrane regije; MapLibre seznam v lastnostih lahko shrani kot niz, zato ga primerjamo kot JSON
const regionFilter = (region: string): FilterSpecification => [
  'in',
  `"${region}"`,
  ['to-string', ['get', 'regions']],
];

const COUNTRY_FILL_COLOR: ExpressionSpecification = [
  'match',
  ['get', 'country'],

  ['Albania', 'Czechia', 'Finland', 'Iceland', 'Italy', 'Lithuania', 'Netherlands', 'Republic of Serbia', 'Ukraine'],
  '#4bd472',

  ['Estonia', 'France', 'Greece', 'Hungary', 'Kosovo', 'Malta', 'Norway', 'Poland', 'Portugal', 'Vatican'],
  '#da0468',

  ['Austria', 'Belgium', 'Cyprus', 'Denmark', 'Montenegro', 'Romania', 'Russia', 'Spain', 'Sweden', 'United Kingdom'],
  '#d22a04',

  ['Croatia', 'Latvia', 'Luxembourg', 'Moldova', 'Monaco', 'North Macedonia', 'San Marino', 'Switzerland', 'Turkey'],
  '#3807dc',

  ['Andorra', 'Belarus', 'Bosnia and Herzegovina', 'Bulgaria', 'Germany', 'Ireland', 'Liechtenstein', 'Slovakia', 'Slovenia'],
  '#d89206',

  '#daa208',
];
const COUNTRY_OUTLINE_COLOR = '#f5f5f5';

const ANSWER_COLOR = '#901457';
const EMPTY_ANSWER: FeatureCollection = { type: 'FeatureCollection', features: [] };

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

export interface EuropeMapRefHandle {
  remove: (r: Marker | Popup) => void;
  addMarker: (lngLat: LngLat) => Marker | null;
  addPopup: (lngLat: LngLat, content: string) => Popup | null;
  clear: () => void;
  highlightCountry: (country: string | null) => void;
  showAnswerGeometry: (geometry: Geometry) => void;
  addAnswerPopup: (
    lngLat: LngLat,
    locationName: string,
    fact: string,
    distance: string,
    distanceTier: 'good' | 'medium' | 'far',
  ) => Popup | null;
}

export type EuropeMapClickEvent = {
  country?: string;
  city?: string;
  point: Point;
  lngLat: LngLat;
};

export type EuropeMapDisplay = {
  country?: boolean;
  city?: boolean;
  navigation?: boolean;
};

type MapProps = {
  display?: EuropeMapDisplay;
  geojson: FeatureCollection<Geometry, GeoJsonProperties>;
  // Obarvane so samo države te regije (properties.regions), ostale imajo le obris. Privzeto europe.
  region?: string;

  onLoaded?: () => void;
  onClick?: (data: EuropeMapClickEvent) => void;
};

export type EuropeMapProps = MapProps &
  Omit<React.ComponentProps<'div'>, keyof MapProps | 'ref'> & {
    ref?: React.Ref<EuropeMapRefHandle>;
  };

const updateSymbolVisibility = (map: MapGL, layer: LayerSpecification) => {
  const id = layer.id;

  const shouldHide =
    layer.type === 'symbol' ||
    /^(road|tunnel|bridge|building|aeroway)/.test(id) ||
    /park|protected|national/i.test(id) ||
    id === 'boundary_3' ||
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

  const bounds = new LngLatBounds();
  for (const [lng, lat] of mainland[0]) {
    bounds.extend([lng, lat]);
  }

  return bounds;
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

const createMap = (
  container: HTMLDivElement,
  { display, geojson, region = DEFAULT_REGION }: MapProps,
): MapGL => {
  const map = new MapGL({
    container,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: INITIAL_VIEW.center,
    zoom: INITIAL_VIEW.zoom,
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

    if (map.getLayer('water')) {
      map.setPaintProperty('water', 'fill-color', '#b9ddf0bf');
    }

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

const EuropeMap = ({ ref, ...props }: EuropeMapProps) => {
  const { display, geojson, region = DEFAULT_REGION, onClick, onLoaded, ...rest } = props;
  const displayGeojson = useMemo(() => withVisibleVatican(geojson), [geojson]);

  const mapContainer = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<MapGL>(null);
  const markers = useRef<Marker[]>([]);
  const popups = useRef<Popup[]>([]);
  const handlersRef = useRef({ onClick, onLoaded });
  const geojsonRef = useRef(displayGeojson);

  useEffect(() => {
    handlersRef.current.onClick = onClick;
    handlersRef.current.onLoaded = onLoaded;
    geojsonRef.current = displayGeojson;
  }, [onClick, onLoaded, displayGeojson]);

  // Ob prvem nalaganju filter nastavi createMap, tu pa ob menjavi regije na že naloženem zemljevidu
  useEffect(() => {
    const map = mapInstance.current;
    if (map?.getLayer('data-layer')) {
      map.setFilter('data-layer', regionFilter(region));
    }
  }, [region]);

  useEffect(() => {
    if (mapContainer.current && !mapInstance.current) {
      const instance = createMap(mapContainer.current, { display, geojson: displayGeojson, region });

      instance.on('idle', () => handlersRef.current.onLoaded?.());
      instance.on('click', (event) => {
        const features = instance.queryRenderedFeatures(event.point);
        const relevantFeatures = features.filter((feature) => feature.layer.id === 'data-layer');
        const clickedFeature =
          relevantFeatures.find((feature) => 'city' in feature.properties && 'country' in feature.properties) ??
          relevantFeatures.find((feature) => 'city' in feature.properties || 'country' in feature.properties);

        handlersRef.current.onClick?.({
          lngLat: event.lngLat,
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

        if (map?.getLayer('highlight-fill')) {
          map.setFilter('highlight-fill', NOTHING_FILTER);
          map.setFilter('highlight-line', NOTHING_FILTER);
        }

        map?.easeTo({
          center: INITIAL_VIEW.center,
          zoom: INITIAL_VIEW.zoom,
          duration: 650,
        });
      },
      showAnswerGeometry: (geometry) => {
        const map = mapInstance.current;
        if (!map) return;
        void map.getSource<GeoJSONSource>('answer')?.setData(geometry);
        const bounds = new LngLatBounds();
        const pacificBounds = new LngLatBounds();
        for (const [lng, lat] of positionsOf(geometry)) {
          bounds.extend([lng, lat]);
          pacificBounds.extend([lng < 0 ? lng + 360 : lng, lat]);
        }
        if (bounds.isEmpty()) return;
        // Izberi krajši razpon za države na obeh straneh 180. poldnevnika.
        const crossesDateline = pacificBounds.getEast() - pacificBounds.getWest() < bounds.getEast() - bounds.getWest();
        const maxZoom = geometry.type === 'Polygon' || geometry.type === 'MultiPolygon' ? 15 : 8;
        map.fitBounds(crossesDateline ? pacificBounds : bounds, { padding: 48, maxZoom, duration: 650 });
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
        eyebrow.style.color = ANSWER_COLOR;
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

        const feature = geojsonRef.current.features.find((f) => f.properties?.country === country);
        const bounds = feature && countryBounds(feature);
        if (bounds) {
          map.easeTo({
            center: bounds.getCenter(),
            zoom: Math.min(map.getZoom() + 0.65, 6),
            duration: 600,
          });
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
    [],
  );

  return <div {...rest} ref={mapContainer} />;
};

export default EuropeMap;
