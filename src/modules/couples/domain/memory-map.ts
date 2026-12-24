import { DomainException } from '@/shared/domain/domain-exception';

export const MAP_VISIBILITIES = ['private', 'partner', 'shared'] as const;
export const MAP_LOCATION_SOURCES = [
  'photo_exif',
  'manual_selection',
  'current_location',
  'imported',
] as const;
export const MAP_MEDIA_TYPES = ['photo', 'video'] as const;
export const MAP_FILTERS = ['all', 'mine', 'partner', 'ours'] as const;

export type MapVisibility = (typeof MAP_VISIBILITIES)[number];
export type MapLocationSource = (typeof MAP_LOCATION_SOURCES)[number];
export type MapMediaType = (typeof MAP_MEDIA_TYPES)[number];
export type MapFilter = (typeof MAP_FILTERS)[number];
export type MapOwnership = 'mine' | 'partner' | 'ours';

export const MAP_LIMITS = {
  titleMax: 80,
  descriptionMax: 500,
  placeMax: 120,
  addressMax: 240,
  cityMax: 80,
  collectionMax: 80,
  mediaMax: 8,
  journeyTitleMax: 80,
  searchMax: 80,
} as const;

export interface MapMemoryRecord {
  id: string;
  homeId: string;
  createdBy: string;
  title: string;
  description: string | null;
  visibility: MapVisibility;
  memoryDate: string;
  capturedAt: Date | null;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  placeName: string | null;
  formattedAddress: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  locationSource: MapLocationSource | null;
  collection: string | null;
  vaultMemoryId: string | null;
  voiceMediaKey: string | null;
  voiceDurationMs: number | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MapMemoryMediaRecord {
  id: string;
  memoryId: string;
  mediaKey: string;
  mediaType: MapMediaType;
  capturedAt: Date | null;
  latitude: number | null;
  longitude: number | null;
  metadataAvailable: boolean;
  displayOrder: number;
  uploadedBy: string;
  createdAt: Date;
}

export interface MapJourneyRecord {
  id: string;
  homeId: string;
  createdBy: string;
  title: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MapJourneyStopRecord {
  id: string;
  journeyId: string;
  memoryId: string;
  displayOrder: number;
}

export interface MapMemoryPrefsRecord {
  userId: string;
  nearbyReminders: boolean;
  updatedAt: Date;
}

export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export function canSeeMapMemory(memory: MapMemoryRecord, userId: string): boolean {
  if (memory.deletedAt) {
    return false;
  }
  if (memory.createdBy === userId) {
    return true;
  }
  return memory.visibility === 'partner' || memory.visibility === 'shared';
}

export function canEditMapMemory(memory: MapMemoryRecord, userId: string): boolean {
  return memory.createdBy === userId && memory.deletedAt === null;
}

export function ownershipOf(memory: MapMemoryRecord, userId: string): MapOwnership {
  if (memory.visibility === 'shared') {
    return 'ours';
  }
  return memory.createdBy === userId ? 'mine' : 'partner';
}

export function matchesFilter(
  memory: MapMemoryRecord,
  userId: string,
  filter: MapFilter,
): boolean {
  if (filter === 'all') {
    return true;
  }
  return ownershipOf(memory, userId) === filter;
}

export function normalizeVisibility(value: unknown): MapVisibility {
  if (value === undefined || value === null || value === '') {
    return 'private';
  }
  if (value === 'private' || value === 'partner' || value === 'shared') {
    return value;
  }
  throw new DomainException('INVALID_MEMORY_MAP', 'visibility must be private, partner, or shared');
}

export function normalizeLocationSource(value: unknown): MapLocationSource | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (
    value === 'photo_exif' ||
    value === 'manual_selection' ||
    value === 'current_location' ||
    value === 'imported'
  ) {
    return value;
  }
  throw new DomainException('INVALID_MEMORY_MAP', 'location source is invalid');
}

export function normalizeTitle(value: unknown, max: number = MAP_LIMITS.titleMax): string {
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_MEMORY_MAP', 'title is required');
  }
  const title = value.trim();
  if (title.length < 1 || title.length > max) {
    throw new DomainException('INVALID_MEMORY_MAP', `title must be 1 to ${max} characters`);
  }
  return title;
}

export function optionalText(value: unknown, max: number, field: string): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_MEMORY_MAP', `${field} must be text`);
  }
  const text = value.trim();
  if (text.length === 0) {
    return null;
  }
  if (text.length > max) {
    throw new DomainException('INVALID_MEMORY_MAP', `${field} must be at most ${max} characters`);
  }
  return text;
}

export function normalizeMemoryDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new DomainException('INVALID_MEMORY_MAP', 'memory date must be YYYY-MM-DD');
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new DomainException('INVALID_MEMORY_MAP', 'memory date is invalid');
  }
  return value;
}

export function normalizeCoordinate(
  value: unknown,
  field: 'latitude' | 'longitude',
): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DomainException('INVALID_MEMORY_MAP', `${field} must be a number`);
  }
  if (field === 'latitude' && (value < -90 || value > 90)) {
    throw new DomainException('INVALID_MEMORY_MAP', 'latitude must be between -90 and 90');
  }
  if (field === 'longitude' && (value < -180 || value > 180)) {
    throw new DomainException('INVALID_MEMORY_MAP', 'longitude must be between -180 and 180');
  }
  return value;
}

export function requirePairedCoordinates(
  latitude: number | null,
  longitude: number | null,
): void {
  if ((latitude === null) !== (longitude === null)) {
    throw new DomainException('INVALID_MEMORY_MAP', 'latitude and longitude must be sent together');
  }
}

export function normalizeBounds(input: {
  north?: unknown;
  south?: unknown;
  east?: unknown;
  west?: unknown;
}): MapBounds | null {
  const values = [input.north, input.south, input.east, input.west];
  if (values.every((value) => value === undefined || value === null || value === '')) {
    return null;
  }
  const north = normalizeCoordinate(Number(input.north), 'latitude');
  const south = normalizeCoordinate(Number(input.south), 'latitude');
  const east = normalizeCoordinate(Number(input.east), 'longitude');
  const west = normalizeCoordinate(Number(input.west), 'longitude');
  if (north === null || south === null || east === null || west === null) {
    throw new DomainException('INVALID_MEMORY_MAP', 'map bounds must include north, south, east, and west');
  }
  if (north < south) {
    throw new DomainException('INVALID_MEMORY_MAP', 'north must be greater than or equal to south');
  }
  return { north, south, east, west };
}

export function inBounds(
  latitude: number,
  longitude: number,
  bounds: MapBounds,
): boolean {
  if (latitude > bounds.north || latitude < bounds.south) {
    return false;
  }
  if (bounds.west <= bounds.east) {
    return longitude >= bounds.west && longitude <= bounds.east;
  }
  return longitude >= bounds.west || longitude <= bounds.east;
}

export function haversineMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function samePlace(
  a: { latitude: number | null; longitude: number | null },
  b: { latitude: number | null; longitude: number | null },
  meters: number = 120,
): boolean {
  if (a.latitude === null || a.longitude === null || b.latitude === null || b.longitude === null) {
    return false;
  }
  return haversineMeters(
    { latitude: a.latitude, longitude: a.longitude },
    { latitude: b.latitude, longitude: b.longitude },
  ) <= meters;
}
