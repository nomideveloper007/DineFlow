const EARTH_RADIUS_METERS = 6_371_000;

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Server-side Haversine great-circle distance calculation in meters.
 * Never trust client-submitted distance calculations.
 */
export function calculateDistanceMeters(origin: GeoPoint, target: GeoPoint): number {
  const dLat = toRadians(target.latitude - origin.latitude);
  const dLon = toRadians(target.longitude - origin.longitude);
  const lat1 = toRadians(origin.latitude);
  const lat2 = toRadians(target.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

export interface GeofenceEvaluation {
  distanceMeters: number;
  geofenceRadiusM: number;
  withinGeofence: boolean;
  marginMeters: number;
}

export function evaluateGeofence(
  branchLocation: GeoPoint,
  customerLocation: GeoPoint,
  geofenceRadiusM: number,
): GeofenceEvaluation {
  const distanceMeters = calculateDistanceMeters(branchLocation, customerLocation);
  const withinGeofence = distanceMeters <= geofenceRadiusM;
  return {
    distanceMeters,
    geofenceRadiusM,
    withinGeofence,
    marginMeters: Math.round((geofenceRadiusM - distanceMeters) * 100) / 100,
  };
}
