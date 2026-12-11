import { LngLat, LngLatBounds, type LngLatBoundsLike, type Map as WorldMap } from 'maplibre-gl';

type FitOptions = { padding: number; duration: number; maxZoom?: number; linear?: boolean };

function zoomForVisibleHeight(map: WorldMap, bounds: LngLatBounds, center: LngLat, zoom: number, space: number) {
  const target = map._camera.transform.clone();
  target.setZoom(zoom);
  target.setCenter(center);
  target.setBearing(0);
  const { lng, lat } = bounds.getCenter();
  const points = [bounds.getNorthWest(), bounds.getNorthEast(), bounds.getSouthWest(), bounds.getSouthEast(),
    new LngLat(lng, bounds.getNorth()), new LngLat(lng, bounds.getSouth()),
    new LngLat(bounds.getWest(), lat), new LngLat(bounds.getEast(), lat)];
  const extent = Math.max(...points.map(point => Math.abs(target.locationToScreenPoint(point).y - target.centerPoint.y)));
  return extent > space + 2 ? target.zoom + Math.log2(space / extent) : zoom;
}

export function createMapCamera(map: WorldMap, viewport?: HTMLElement | null) {
  const container = map.getContainer();
  let frame: number | undefined;
  let refit: (() => void) | undefined;
  const clearRefit = () => { refit = undefined; };

  function syncPadding() {
    if (!viewport) return;
    const bounds = container.getBoundingClientRect();
    const visible = viewport.getBoundingClientRect();
    const top = Math.max(0, Math.round(visible.top - bounds.top));
    const bottom = Math.max(0, Math.round(bounds.bottom - visible.bottom));
    const padding = map.getPadding();
    if (padding.top === top && padding.bottom === bottom) return;

    const pending = refit;
    container.style.setProperty('--map-inset-top', `${top}px`);
    map.setPadding({ top, bottom, left: 0, right: 0 });
    pending?.();
  }

  function fit(area: LngLatBoundsLike, options: FitOptions) {
    const { top = 0, bottom = 0 } = map.getPadding();
    const height = container.clientHeight - top - bottom;
    if (height <= 0 || !container.clientWidth) return;
    const padding = Math.min(options.padding, height / 4, container.clientWidth / 4);
    const maxZoom = options.maxZoom ?? map.getMaxZoom();
    const bounds = LngLatBounds.convert(area);
    const point = bounds.getWest() === bounds.getEast() && bounds.getNorth() === bounds.getSouth();
    const camera = point ? { center: bounds.getCenter(), zoom: maxZoom } : map.cameraForBounds(bounds, { padding, maxZoom });
    if (!camera?.center || camera.zoom === undefined) return;

    const zoom = !point && viewport && (top || bottom)
      ? zoomForVisibleHeight(map, bounds, LngLat.convert(camera.center), camera.zoom, height / 2 - padding)
      : camera.zoom;
    map.stop();
    refit = () => fit(area, options);
    map.once('moveend', clearRefit);
    const destination = { ...camera, zoom, duration: options.duration };
    if (options.linear) map.easeTo(destination);
    else map.flyTo(destination);
  }

  const observer = viewport && new ResizeObserver(syncPadding);
  if (viewport && observer) {
    observer.observe(viewport);
    observer.observe(container);
    syncPadding();
  }

  return {
    fit,
    afterLayout(update: (fitBounds: typeof fit) => void) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = undefined;
        syncPadding();
        update(fit);
      });
    },
    remove() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      map.off('moveend', clearRefit);
      observer?.disconnect();
    },
  };
}
