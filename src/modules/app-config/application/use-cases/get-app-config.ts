import type {
  AppConfigView,
  FeatureFlags,
  VinylLimits,
} from '@/modules/app-config/domain/app-config';

export class GetAppConfig {
  constructor(
    private readonly dependencies: {
      features: FeatureFlags;
      realtimePath: string;
      vinylLimits: VinylLimits;
    },
  ) {}

  execute(): AppConfigView {
    const { features } = this.dependencies;
    return {
      features: { ...features },
      realtime: {
        enabled:
          features.vinylRecords ||
          features.locationSharing ||
          features.batteryTogether ||
          features.decisionRoulette ||
          features.timeCapsules ||
          features.specialMoments ||
          features.watchParty ||
          features.walkieTalkie ||
          features.coupleTrivia ||
          features.telepathy ||
          features.scratchOff ||
          features.splitSnap ||
          features.coDraw ||
          features.wishlist ||
          features.memoryMap,
        path: this.dependencies.realtimePath,
      },
      vinyl: features.vinylRecords ? this.dependencies.vinylLimits : null,
    };
  }
}
