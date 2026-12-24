export interface FeatureFlags {
  spotify: boolean;
  vinylRecords: boolean;
  listenTogether: boolean;
  locationSharing: boolean;
  batteryTogether: boolean;
  decisionRoulette: boolean;
  timeCapsules: boolean;
  specialMoments: boolean;
  watchParty: boolean;
  walkieTalkie: boolean;
  coupleTrivia: boolean;
  telepathy: boolean;
  scratchOff: boolean;
  splitSnap: boolean;
  coDraw: boolean;
  wishlist: boolean;
  memoryMap: boolean;
}

export interface VinylLimits {
  maxTracksPerSide: number;
  maxRecordsPerHome: number;
  maxTrackDurationMs: number;
  maxAudioBytes: number;
  maxImageBytes: number;
  audioContentTypes: readonly string[];
  imageContentTypes: readonly string[];
}

/** What a client needs before it decides which features to show and which services to call. */
export interface AppConfigView {
  features: FeatureFlags;
  realtime: { enabled: boolean; path: string };
  vinyl: VinylLimits | null;
}
