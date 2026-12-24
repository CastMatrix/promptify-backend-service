import {
  COORDINATE_MAX,
  DOODLE_MAX_POINTS,
  DOODLE_MAX_STROKES,
  DOODLE_WIDTHS,
} from '@/modules/couples/domain/catalog';
import { DomainException } from '@/shared/domain/domain-exception';

export const CODRAW_RULES = {
  /** Shared logical canvas so strokes land in the same place on every phone. */
  canvasSize: 1000,
  maxStrokes: DOODLE_MAX_STROKES,
  maxPoints: DOODLE_MAX_POINTS,
  liveMaxPoints: 80,
};

export interface CoDrawPoint {
  x: number;
  y: number;
}

/** A finished stroke on the shared canvas. authorId is stamped by the server. */
export interface CoDrawStroke {
  id: string;
  color: string;
  width: (typeof DOODLE_WIDTHS)[number];
  points: CoDrawPoint[];
  authorId: string;
}

export interface CoDrawSessionRecord {
  homeId: string;
  strokes: CoDrawStroke[];
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export function emptyCoDrawSession(homeId: string, now: Date): CoDrawSessionRecord {
  return {
    homeId,
    strokes: [],
    revision: 0,
    createdAt: now,
    updatedAt: now,
  };
}

const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

function readPoint(value: unknown, path: string): CoDrawPoint {
  if (!value || typeof value !== 'object') {
    throw new DomainException('INVALID_CODRAW_STROKE', `${path} must be a point`);
  }
  const point = value as { x?: unknown; y?: unknown };
  if (
    typeof point.x !== 'number' ||
    typeof point.y !== 'number' ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    point.x < 0 ||
    point.y < 0 ||
    point.x > COORDINATE_MAX ||
    point.y > COORDINATE_MAX
  ) {
    throw new DomainException('INVALID_CODRAW_STROKE', `${path} is out of range`);
  }
  return { x: point.x, y: point.y };
}

function readWidth(value: unknown): CoDrawStroke['width'] {
  if (value === 3 || value === 6 || value === 12) {
    return value;
  }
  throw new DomainException('INVALID_CODRAW_STROKE', 'width must be 3, 6, or 12');
}

/** Validates a client stroke before the server stamps the author. */
export function normalizeCoDrawStroke(
  value: unknown,
  authorId: string,
  maxPoints: number = CODRAW_RULES.maxPoints,
): CoDrawStroke {
  if (!value || typeof value !== 'object') {
    throw new DomainException('INVALID_CODRAW_STROKE', 'stroke must be an object');
  }
  const stroke = value as {
    id?: unknown;
    color?: unknown;
    width?: unknown;
    points?: unknown;
  };
  if (typeof stroke.id !== 'string' || stroke.id.trim().length < 1 || stroke.id.length > 64) {
    throw new DomainException('INVALID_CODRAW_STROKE', 'stroke id is invalid');
  }
  if (typeof stroke.color !== 'string' || !COLOR_PATTERN.test(stroke.color)) {
    throw new DomainException('INVALID_CODRAW_STROKE', 'color must be #RRGGBB');
  }
  if (!Array.isArray(stroke.points) || stroke.points.length < 1 || stroke.points.length > maxPoints) {
    throw new DomainException('INVALID_CODRAW_STROKE', 'stroke points are invalid');
  }
  return {
    id: stroke.id.trim(),
    color: stroke.color.toUpperCase(),
    width: readWidth(stroke.width),
    points: stroke.points.map((point, index) => readPoint(point, `points[${index}]`)),
    authorId,
  };
}

export function readStoredStrokes(value: unknown): CoDrawStroke[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const strokes: CoDrawStroke[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const authorId = (item as { authorId?: unknown }).authorId;
    if (typeof authorId !== 'string') {
      continue;
    }
    try {
      strokes.push(normalizeCoDrawStroke(item, authorId));
    } catch {
      // Drop a malformed stored stroke rather than failing the whole canvas.
    }
  }
  return strokes;
}
