import React, { useEffect, useMemo, useRef, useImperativeHandle } from 'react';
import {
  Map as MapGL,
  NavigationControl,
  Marker,
  Popup,
  LngLatBounds,
  type Point,
  type FilterSpecification,
  type LayerSpecification,
  type LngLat,
  type LngLatLike,
  type LngLatBoundsLike,
} from 'maplibre-gl';
import styles from './WorldMap.module.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry, LineString, Position } from 'geojson';

const REGION_BOUNDS = {
  europe: [[-25, 34], [44, 71]],
  africa: [[-26, -36], [58, 38]],
  asia: [[27, -11], [179, 76]],
  north_america: [[-168, 7], [-12, 80]],
  south_america: [[-82, -56], [-34, 13]],
  oceania: [[110, -49], [205, 20]],
  antarctica: [[-135, -84], [135, -62]],
} satisfies Record<string, LngLatBoundsLike>;

export type MapRegion = keyof typeof REGION_BOUNDS;

const NOTHING_FILTER: FilterSpecification = ['==', ['get', 'country'], ''];

const DEFAULT_REGION = 'europe';
// Države izbrane regije; MapLibre seznam v lastnostih lahko shrani kot niz, zato ga primerjamo kot JSON
const regionFilter = (region: MapRegion): FilterSpecification =>
  region === 'antarctica'
    ? ['==', ['get', 'country'], 'Antarctica']
    : ['in', `"${region}"`, ['to-string', ['get', 'regions']]];

const COUNTRY_PALETTE = ['#4bd472', '#da0468', '#d22a04', '#3807dc', '#d89206'];
const COUNTRY_OUTLINE_COLOR = '#f5f5f5';

const getCountryColor = (country: unknown) => {
  if (typeof country !== 'string') return '#daa208';
  let hash = 0;
  for (const letter of country) hash = (31 * hash + letter.charCodeAt(0)) >>> 0;
  return COUNTRY_PALETTE[hash % COUNTRY_PALETTE.length];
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

const ANSWER_LINE_SOURCE = 'answer-connector-source';
const ANSWER_LINE_LAYER = 'answer-connector-layer';

export interface WorldMapRefHandle {
  remove: (r: Marker | Popup) => void;
  addMarker: (lngLat: LngLat) => Marker | null;
  addPopup: (lngLat: LngLat, content: string) => Popup | null;
  clear: () => void;
  highlightCountries: (countries: string[] | null) => void;
  setSelectedCountries: (countries: readonly string[] | null) => void;
  setAnswerCountries: (countries: readonly string[] | null, miss?: { guess: LngLatLike; target: LngLatLike }) => void;
  showAnswerLocation: (lngLat: LngLat) => void;
  addDottedLine: (start: LngLat, end: LngLat) => void;

  addAnswerMarker: (lngLat: LngLat) => Marker | null;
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

const ringArea = (ring: Position[]) =>
  Math.abs(
    ring.reduce((sum, [lng, lat], index) => {
      const [nextLng, nextLat] = ring[(index + 1) % ring.length];
      return sum + lng * nextLat - nextLng * lat;
    }, 0),
  ) / 2;

// Samo največji del države, da čezmorska ozemlja (npr. Francije) ne odmaknejo pogleda iz Evrope
const countryBounds = (feature: Feature<Geometry, GeoJsonProperties>): LngLatBounds | null => {
  const { geometry } = feature;
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') {
    return null;
  }

  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const mainland = polygons.reduce((largest, polygon) =>
    ringArea(polygon[0]) > ringArea(largest[0]) ? polygon : largest,
  );

  const bounds = new LngLatBounds();
  for (const [lng, lat] of mainland[0]) {
    bounds.extend([lng, lat]);
  }

  return bounds;
};

const pointInRing = (point: LngLat, ring: Position[]) => {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];

    if (
      (yi > point.lat) !== (yj > point.lat) &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }

  return inside;
};

const containsPoint = (
  feature: Feature<Geometry, GeoJsonProperties>,
  point: LngLat,
) => {
  const geometry = feature.geometry;

  if (geometry.type === 'Polygon') {
    return (
      pointInRing(point, geometry.coordinates[0]) &&
      !geometry.coordinates.slice(1).some((ring) => pointInRing(point, ring))
    );
  }

  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some(
      (polygon) =>
        pointInRing(point, polygon[0]) &&
        !polygon.slice(1).some((ring) => pointInRing(point, ring)),
    );
  }

  return false;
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
    minZoom: 1,
    maxZoom: 10,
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
      data: {
        ...geojson,
        features: geojson.features.map((feature) => ({
          ...feature,
          properties: { ...feature.properties, color: getCountryColor(feature.properties?.country) },
        })),
      },
    });

    map.addLayer({
      id: 'data-layer',
      type: 'fill',
      source: 'data',
      filter: regionFilter(region),
      paint: {
        'fill-color': ['get', 'color'],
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
        'fill-color': ['get', 'color'],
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
  });

  return map;
};

const WorldMap = ({ ref, ...props }: WorldMapProps) => {
  const { display, geojson, region = DEFAULT_REGION, onClick, onLoaded, ...rest } = props;
  // Isti podatki za risanje in za iskanje države pod točko, da se po odgovoru osvetli Vatikan
  const displayGeojson = useMemo(() => withVisibleVatican(geojson), [geojson]);

  const mapContainer = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<MapGL>(null);
  const markers = useRef<Marker[]>([]);
  const popups = useRef<Popup[]>([]);
  const handlersRef = useRef({ onClick, onLoaded });
  const geojsonRef = useRef(displayGeojson);

  const getAnswerColor = (lngLat: LngLat) => {
    const feature = geojsonRef.current.features.find((feature) =>
      containsPoint(feature, lngLat),
    );
    return getCountryColor(feature?.properties?.country);
  };

  useEffect(() => {
    handlersRef.current.onClick = onClick;
    handlersRef.current.onLoaded = onLoaded;
    geojsonRef.current = displayGeojson;
  }, [onClick, onLoaded, displayGeojson]);

  useEffect(() => {
    if (mapContainer.current && !mapInstance.current) {
      const instance = createMap(mapContainer.current, { display, geojson: displayGeojson, region });

      instance.on('idle', () => handlersRef.current.onLoaded?.());
      instance.on('click', (event) => {
        const relevantFeatures = instance.queryRenderedFeatures(event.point, { layers: ['data-layer'] });
        const clickedFeature =
          relevantFeatures.find((feature) => 'city' in feature.properties && 'country' in feature.properties) ??
          relevantFeatures.find((feature) => 'city' in feature.properties || 'country' in feature.properties);

        handlersRef.current.onClick?.({
          lngLat: event.lngLat,
          point: event.point,
          city: clickedFeature?.properties.city,
          country: clickedFeature?.properties.country ?? geojsonRef.current.features.find((feature) =>
            containsPoint(feature, event.lngLat),
          )?.properties?.country,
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

  useEffect(() => {
    const map = mapInstance.current;
    if (!map) return;
    const applyRegion = () => {
      map.setFilter('data-layer', regionFilter(region));
      map.fitBounds(REGION_BOUNDS[region], { padding: 20, duration: 500 });
    };
    if (map.getLayer('data-layer')) applyRegion();
    else map.once('load', applyRegion);
    return () => { map.off('load', applyRegion); };
  }, [region]);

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

        if (map?.getLayer(ANSWER_LINE_LAYER)) {
          map.removeLayer(ANSWER_LINE_LAYER);
        }
        if (map?.getSource(ANSWER_LINE_SOURCE)) {
          map.removeSource(ANSWER_LINE_SOURCE);
        }

        if (map?.getLayer('highlight-fill')) {
          map.setFilter('highlight-fill', NOTHING_FILTER);
          map.setFilter('highlight-line', NOTHING_FILTER);
        }

        if (map) {
          setCountryOverlay(map, 'selected', null);
          setCountryOverlay(map, 'answer', null);
          map.fitBounds(REGION_BOUNDS[region], { padding: 20, duration: 650 });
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

        const bounds = new LngLatBounds().extend(miss.guess).extend(miss.target);
        map.fitBounds(bounds, { padding: 48, maxZoom: map.getZoom(), duration: 650 });
      },
      showAnswerLocation: (lngLat: LngLat) => {
        const map = mapInstance.current;
        if (!map?.getLayer('highlight-fill')) return;

        const feature = geojsonRef.current.features.find((feature) =>
          containsPoint(feature, lngLat),
        );

        const country = feature?.properties?.country;

        const filter: FilterSpecification =
          typeof country === 'string'
            ? ['==', ['get', 'country'], country]
            : NOTHING_FILTER;

        map.setFilter('highlight-fill', filter);
        map.setFilter('highlight-line', filter);

        map.easeTo({
          center: lngLat,
          zoom: Math.min(map.getZoom() + 0.45, 6),
          duration: 650,
        });
      },
      addDottedLine: (start, end) => {
        const map = mapInstance.current;
        if (!map) return;
        const answerColor = getAnswerColor(end);

        if (map.getLayer(ANSWER_LINE_LAYER)) {
          map.removeLayer(ANSWER_LINE_LAYER);
        }
        if (map.getSource(ANSWER_LINE_SOURCE)) {
          map.removeSource(ANSWER_LINE_SOURCE);
        }

        const route: Feature<LineString, GeoJsonProperties> = {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [start.lng, start.lat],
              [end.lng, end.lat],
            ],
          },
        };

        map.addSource(ANSWER_LINE_SOURCE, {
          type: 'geojson',
          data: route,
        });

        map.addLayer({
          id: ANSWER_LINE_LAYER,
          type: 'line',
          source: ANSWER_LINE_SOURCE,
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': answerColor,
            'line-width': 2.5,
            'line-opacity': 0.95,
            'line-dasharray': [0.1, 1.5],
          },
        });
      },
      addAnswerMarker: (lngLat) => {
        const map = mapInstance.current;
        if (!map) return null;
        const answerColor = getAnswerColor(lngLat);

        const marker = new Marker({ color: answerColor })
          .setLngLat(lngLat)
          .addTo(map);

        markers.current.push(marker);
        return marker;
      },
      addAnswerPopup: (lngLat, locationName, fact, distance, distanceTier) => {
        const map = mapInstance.current;
        if (!map) return null;
        const answerColor = getAnswerColor(lngLat);

        const card = document.createElement('div');
        card.className = styles.answerPopup;

        const header = document.createElement('div');
        header.className = styles.answerPopupHeader;

        const titleGroup = document.createElement('div');
        titleGroup.className = styles.answerPopupTitleGroup;

        const dot = document.createElement('span');
        dot.className = styles.answerPopupDot;
        dot.style.backgroundColor = answerColor;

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
        eyebrow.style.color = answerColor;
        eyebrow.textContent = 'ALI VEŠ?';

        const factText = document.createElement('p');
        factText.className = styles.answerPopupFact;
        factText.textContent = fact;

        card.append(header, eyebrow, factText);

        const popup = new Popup({
          closeButton: false,
          closeOnClick: false,
          closeOnMove: false,
          anchor: 'left',
          offset: [14, 0],
          maxWidth: '340px',
          className: styles.answerPopupRoot,
        })
          .setLngLat(lngLat)
          .setDOMContent(card)
          .addTo(map);

        popups.current.push(popup);
        return popup;
      },
      highlightCountries: (countries) => {
        const map = mapInstance.current;
        if (!map?.getLayer('highlight-fill')) return;

        const filter: FilterSpecification = countries
          ? ['in', ['get', 'country'], ['literal', countries]]
          : NOTHING_FILTER;

        map.setFilter('highlight-fill', filter);
        map.setFilter('highlight-line', filter);

        if (!countries) {
          return;
        }

        const bounds = new LngLatBounds();

        for (const feature of geojsonRef.current.features) {
          if (countries.includes(feature.properties?.country)) {
            const featureBounds = countryBounds(feature);
            if (featureBounds) bounds.extend(featureBounds);
          }
        }

        if (!bounds.isEmpty()) {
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
    [region],
  );

  return <div {...rest} ref={mapContainer} />;
};

export default WorldMap;
