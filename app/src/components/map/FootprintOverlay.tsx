import { UserAvatarMarker, type UserAvatarMarkerHandle } from './UserAvatarMarker';
import type { Coordinates } from '@/types/map';
import type { Ref } from 'react';
import { GeoJSONSource, type GeoJSONSourceRef, Layer } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useState } from 'react';

import {
  BADGE_PIN_BORDER_COLOR,
  BADGE_PIN_CIRCLE_RADIUS,
  BADGE_PIN_ICON_SCALE,
  BADGE_PIN_SELECTED_BORDER_COLOR,
  BADGE_PIN_SELECTED_CIRCLE_RADIUS,
  BADGE_PIN_SELECTED_ICON_SCALE,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS,
  OSM_MAX_ZOOM,
} from '@/constants/map';
import { timeBlendAt } from './brightnessModel';
import { trackLineColorForBlend } from './timePalette';
import type { FootprintPoint } from '@/lib/footprints';

import {
  buildSinglePointGeoJson,
  buildTrajectoryGeoJson,
  buildVisitedSpotsGeoJson,
  type VisitedSpotItem,
} from './footprintOverlayModel';

export function useTrackLineColor(coords: Coordinates | null) {
  const [blend, setBlend] = useState(() => timeBlendAt(new Date(), coords));
  useEffect(() => {
    const refresh = () => setBlend(timeBlendAt(new Date(), coords));
    refresh();
    const timer = setInterval(refresh, 60_000);
    return () => clearInterval(timer);
  }, [coords]);
  return trackLineColorForBlend(blend);
}

export interface FootprintOverlayData {
  playback?: {
    coordinate: Coordinates;
    bearing: number | null;
    segment: number;
    following: boolean;
    stopFollowing: () => void;
  };
  points: FootprintPoint[];
  visitedItems: VisitedSpotItem[];
  onVisitedSpotPress: (item: VisitedSpotItem) => void;
}

export function FootprintOverlay({
  variant, initialZoom, initialCameraBearingDeg, markerRef, playback, coords = null,
  points,
  visitedItems,
  onVisitedSpotPress,
  visitedSourceRef,
  onClusterPress,
}: FootprintOverlayData & {
  coords?: Coordinates | null;
  variant: '2d' | '3d';
  initialZoom: number;
  initialCameraBearingDeg?: number;
  markerRef: Ref<UserAvatarMarkerHandle>;
  visitedSourceRef?: Ref<GeoJSONSourceRef>;
  onClusterPress?: (clusterId: number, coordinates: [number, number]) => void;
}) {
  const trackColor = useTrackLineColor(coords);
  const suffix = variant === '3d' ? '-3d' : '';
  const trajectoryLineGeoJson = useMemo(() => buildTrajectoryGeoJson(points), [points]);
  const singlePointGeoJson = useMemo(() => buildSinglePointGeoJson(points), [points]);
  const visitedSpotsGeoJson = useMemo(() => buildVisitedSpotsGeoJson(visitedItems), [visitedItems]);

  return (
    <>
      <GeoJSONSource id={`footprint-trajectory${suffix}-source`} data={trajectoryLineGeoJson}>
        <Layer
          id={`footprint-trajectory${suffix}-line`}
          type="line"
          layout={{
            'line-cap': 'round',
            'line-join': 'round',
          }}
          paint={{
            'line-color': trackColor,
            'line-width': 4,
            'line-opacity': 0.92,
          }}
        />
      </GeoJSONSource>

      <GeoJSONSource id={`footprint-single-point${suffix}-source`} data={singlePointGeoJson}>
        <Layer
          id={`footprint-single-point${suffix}-circle`}
          type="circle"
          paint={{
            'circle-radius': 7,
            'circle-color': trackColor,
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#FFFFFF',
          }}
        />
      </GeoJSONSource>

      <GeoJSONSource
        ref={visitedSourceRef}
        id={`footprint-visited-spots${suffix}-source`}
        data={visitedSpotsGeoJson}
        cluster
        clusterRadius={CLUSTER_RADIUS}
        clusterMaxZoom={CLUSTER_MAX_ZOOM}
        maxzoom={OSM_MAX_ZOOM}
        onPress={(event) => {
          event.stopPropagation();
          const feature = event.nativeEvent.features?.[0];
          const props = (feature?.properties ?? {}) as Record<string, unknown>;
          // Cluster tapped: let the host map zoom to expand it (mirrors Map2DView spots).
          const isCluster = Boolean(props.cluster) || typeof props.cluster_id === 'number';
          if (isCluster) {
            const coordinates =
              feature?.geometry.type === 'Point'
                ? (feature.geometry.coordinates as [number, number])
                : event.nativeEvent.lngLat;
            onClusterPress?.(Number(props.cluster_id), coordinates);
            return;
          }
          const id = Number(props.spot_id);
          const item = visitedItems.find(({ spot }) => spot.spotId === id);
          if (item) onVisitedSpotPress(item);
        }}
      >
        {/* Cluster outer translucent halo (same palette as main map spot clusters) */}
        <Layer
          id={`footprint-visited-cluster${suffix}-halo`}
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-radius': ['step', ['get', 'point_count'], 22, 10, 26, 100, 30],
            'circle-color': [
              'step',
              ['get', 'point_count'],
              'rgba(110, 204, 57, 0.35)',
              10,
              'rgba(240, 194, 12, 0.35)',
              100,
              'rgba(241, 128, 23, 0.35)',
            ],
          }}
        />

        {/* Cluster inner solid circle */}
        <Layer
          id={`footprint-visited-cluster${suffix}-circle`}
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-radius': ['step', ['get', 'point_count'], 16, 10, 19, 100, 22],
            'circle-color': [
              'step',
              ['get', 'point_count'],
              '#6ECC39',
              10,
              '#F0C20C',
              100,
              '#F18017',
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#FFFFFF',
          }}
        />

        {/* Cluster count label */}
        <Layer
          id={`footprint-visited-cluster${suffix}-count`}
          type="symbol"
          filter={['has', 'point_count']}
          layout={{
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 13,
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          }}
          paint={{
            'text-color': '#0F172A',
          }}
        />

        <Layer
          id={`footprint-visited-spot${suffix}-selected-halo`}
          type="circle"
          filter={['all', ['!', ['has', 'point_count']], ['==', ['get', 'is_selected'], true]]}
          paint={{
            'circle-radius': 20,
            'circle-color': 'rgba(21, 128, 61, 0.25)',
          }}
        />
        <Layer
          id={`footprint-visited-spot${suffix}-circle`}
          type="circle"
          filter={['!', ['has', 'point_count']]}
          paint={{
            'circle-radius': [
              'case', ['get', 'is_selected'], BADGE_PIN_SELECTED_CIRCLE_RADIUS, BADGE_PIN_CIRCLE_RADIUS,
            ],
            'circle-color': '#FFFFFF',
            'circle-stroke-width': 3,
            'circle-stroke-color': [
              'case', ['get', 'is_selected'], BADGE_PIN_SELECTED_BORDER_COLOR, BADGE_PIN_BORDER_COLOR,
            ],
          }}
        />
        <Layer
          id={`footprint-visited-spot${suffix}-badge`}
          type="symbol"
          filter={['!', ['has', 'point_count']]}
          layout={{
            'icon-image': ['get', 'badge_icon_id'],
            'icon-anchor': 'center',
            'icon-size': [
              'case', ['get', 'is_selected'], BADGE_PIN_SELECTED_ICON_SCALE, BADGE_PIN_ICON_SCALE,
            ],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          }}
        />
      </GeoJSONSource>
      {playback && (
        <UserAvatarMarker
          key={playback.segment}
          ref={markerRef}
          idPrefix={'footprint-playback' + suffix}
          userLocation={playback.coordinate}
          movementCourseDeg={playback.bearing}
          initialZoom={initialZoom}
          initialCameraBearingDeg={initialCameraBearingDeg}
          mode={variant}
        />
      )}
    </>
  );
}
