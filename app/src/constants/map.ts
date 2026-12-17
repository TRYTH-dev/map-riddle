import type { StyleSpecification } from '@maplibre/maplibre-react-native';

/**
 * Map configuration and parity constants.
 *
 * All numeric thresholds are copied directly from the Web source of truth:
 * - html/script/map/map.js
 * - html/api/lib/geo.php
 * - html/api/spots.php
 * - html/api/lib/spot_master.php
 */

/** OSM raster tile template matching Web Leaflet L.tileLayer (map.js:250). */
export const OSM_RASTER_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_TILE_SIZE = 256;
export const OSM_MIN_ZOOM = 0;
export const OSM_MAX_ZOOM = 19;
export const OSM_ATTRIBUTION = '© OpenStreetMap 貢献者';
export const OSM_USER_AGENT = 'Kankore/1.0 (https://map-riddle.zyuuuukak1n.dev)';
export const OSM_TILE_HOST_PATTERN = 'tile\\.openstreetmap\\.org';

/**
 * Free OpenFreeMap glyphs endpoint used by MapLibre symbol layers (e.g. cluster counts).
 * Same free provider already used by Kankore's 3D map style.
 */
export const MAP_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

/** Default initial center: Kobe Sannomiya [lng, lat] (map.js:240: [34.7025, 135.1955]). */
export const DEFAULT_MAP_CENTER: [number, number] = [135.1955, 34.7025];

/** Initial view zoom when user location is resolved (map.js:2234). */
export const INITIAL_USER_ZOOM = 15;

/** Max zoom when fitting all spots as initial fallback (map.js:2235). */
export const INITIAL_FALLBACK_MAX_ZOOM = 8;

/** Max milliseconds to wait for initial GPS fix before falling back to all-spots view (map.js:2236). */
export const INITIAL_GEO_WAIT_MS = 3000;

/** Zoom applied when the user taps the locate/recenter button (map.js:2368). */
export const LOCATE_CENTER_ZOOM = 18;

/** Zoom applied when focusing on a specific spot (map.js:1264, 3271, 3484). */
export const SPOT_FOCUS_ZOOM = 17;

/** Zoom delta per tap on the +/- zoom controls. */
export const ZOOM_CONTROL_STEP = 1;

/** Map camera animation duration in milliseconds. */
export const CAMERA_ANIMATION_DURATION_MS = 350;

/** Padding (pt) used for fitBounds (map.js:2266: padding: [40, 40]). */
export const FIT_BOUNDS_PADDING = {
  top: 40,
  right: 40,
  bottom: 40,
  left: 40,
} as const;

/** Clustering radius in pixels (map.js:1632: maxClusterRadius: 60). */
export const CLUSTER_RADIUS = 60;

/** Zoom at which clustering is disabled (map.js:1633: disableClusteringAtZoom: 16). */
export const CLUSTER_DISABLE_AT_ZOOM = 16;

/**
 * MapLibre GeoJSONSource `clusterMaxZoom` is inclusive (max zoom AT WHICH points cluster),
 * so setting `CLUSTER_DISABLE_AT_ZOOM - 1` (= 15) disables clustering at zoom >= 16.
 */
export const CLUSTER_MAX_ZOOM = CLUSTER_DISABLE_AT_ZOOM - 1;

/** Default check-in challenge radius in meters (map.js:260, spots.checkin_radius_m). */
export const DEFAULT_CHECKIN_RADIUS_M = 50;

/** Expanded check-in radius when range_ticket is active (map.js:287, items master). */
export const EXPANDED_CHECKIN_RADIUS_M = 200;

/** Earth radius in meters used by server/Web Haversine distance (html/api/lib/geo.php:5). */
export const EARTH_RADIUS_M = 6371000;

/** Max pin-match distance in meters (map.js:2608: PIN_MATCH_MAX_DISTANCE_M = 150). */
export const PIN_MATCH_MAX_DISTANCE_M = 150;

/** Location watch interval / distance matching Web geolocation options (map.js:2413-2415). */
export const LOCATION_WATCH_TIME_INTERVAL_MS = 3000;
export const LOCATION_WATCH_DISTANCE_INTERVAL_M = 3;
export const LOCATION_GET_TIMEOUT_MS = 10000;

/** Number of polygon vertices used to draw the 50m user range circle GeoJSON. */
export const RANGE_CIRCLE_SEGMENTS = 64;

/** Pin & badge rendering dimensions matching Web map.js (lines 1354, 1371, 1517-1520). */
export const DEFAULT_PIN_ICON_ID = 'pin-default';
export const BADGE_FALLBACK_ICON_ID = 'badge-fallback';
export const DEFAULT_PIN_ICON_SIZE = 1;
export const SELECTED_PIN_ICON_SIZE = 2;

/**
 * Badge images in html/assets/badges/spot_<id>.png are 512x512 full-bleed circles.
 * Remote URL images in MapLibre RN load at scale 1, so icon-size = targetDp / 512.
 */
export const BADGE_SOURCE_PX = 512;
export const BADGE_PIN_CIRCLE_RADIUS = 20;
export const BADGE_PIN_SELECTED_CIRCLE_RADIUS = 32;
export const BADGE_PIN_ICON_SCALE = 36 / BADGE_SOURCE_PX;
export const BADGE_PIN_SELECTED_ICON_SCALE = 58 / BADGE_SOURCE_PX;
export const BADGE_PIN_BORDER_COLOR = '#10B981';
export const BADGE_PIN_SELECTED_BORDER_COLOR = '#EF4444';

/** User range circle styling matching Web map.js:2332-2339. */
export const USER_RANGE_CIRCLE_STROKE_COLOR = '#3B82F6';
export const USER_RANGE_CIRCLE_STROKE_OPACITY = 0.55;
export const USER_RANGE_CIRCLE_FILL_COLOR = '#60A5FA';
export const USER_RANGE_CIRCLE_FILL_OPACITY = 0.1;

/**
 * Minimal empty MapLibre style specification with OSM background color and OpenFreeMap glyphs.
 * Raster tiles are mounted via <RasterSource> + <Layer type="raster" /> inside <Map>.
 */
export const BASE_RASTER_MAP_STYLE: StyleSpecification = {
  version: 8,
  glyphs: MAP_GLYPHS_URL,
  sources: {},
  layers: [
    {
      id: 'map-background',
      type: 'background',
      paint: {
        'background-color': '#F2EFE9',
      },
    },
  ],
};
