import { Router } from 'express';
import type { RequestHandler } from 'express';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import { validate } from '@/shared/presentation/middleware/validate';
import type { CoupleController } from '@/modules/couples/presentation/controllers/couple.controller';
import type { ChatController } from '@/modules/couples/presentation/controllers/chat.controller';
import {
  answerBodySchema,
  chatEditBodySchema,
  chatHistoryQuerySchema,
  chatMessageParamsSchema,
  chatReadBodySchema,
  chatSendBodySchema,
  createMemoryBodySchema,
  distanceBodySchema,
  joinHomeBodySchema,
  listMemoriesQuerySchema,
  batteryBodySchema,
  decisionAskBodySchema,
  capsuleCreateBodySchema,
  capsuleParamsSchema,
  customOccasionBodySchema,
  customOccasionParamsSchema,
  momentCreateBodySchema,
  momentParamsSchema,
  momentResponseBodySchema,
  decisionHistoryQuerySchema,
  decisionIdeaParamsSchema,
  decisionTitleBodySchema,
  locationBodySchema,
  meetupBodySchema,
  memoryParamsSchema,
  milestoneBodySchema,
  moodBodySchema,
  reactionBodySchema,
  snapUploadBodySchema,
  triviaAnswerBodySchema,
  triviaQuestionBodySchema,
  triviaStartBodySchema,
  telepathyStartBodySchema,
  telepathySubmitBodySchema,
  scratchBirthdayBodySchema,
  scratchCustomBodySchema,
  scratchFoilBodySchema,
  scratchOccasionBodySchema,
  scratchPercentBodySchema,
  splitSnapMemoryParamsSchema,
  splitSnapStartBodySchema,
  splitSnapSubmitBodySchema,
  splitSnapVaultBodySchema,
  codrawStrokeBodySchema,
  watchReadyBodySchema,
  watchShowBodySchema,
  wishCommentBodySchema,
  wishCommentParamsSchema,
  wishCompleteBodySchema,
  wishCreateBodySchema,
  wishMatchParamsSchema,
  wishParamsSchema,
  wishPlanBodySchema,
  wishRandomQuerySchema,
  wishReactionBodySchema,
  wishStatusBodySchema,
  wishSurpriseBodySchema,
  wishUpdateBodySchema,
  mapJourneyParamsSchema,
  mapJourneyUpdateBodySchema,
  mapJourneyWriteBodySchema,
  mapMemoryCreateBodySchema,
  mapMemoryMediaBodySchema,
  mapMemoryParamsSchema,
  mapMemoryQuerySchema,
  mapMemoryUpdateBodySchema,
  mapPlaceReverseQuerySchema,
  mapPlaceSearchQuerySchema,
  mapPrefsBodySchema,
  mapReliveQuerySchema,
  mapTimelineQuerySchema,
} from '@/modules/couples/presentation/validators/couple.validators';

export function createCoupleRouter(input: {
  controller: CoupleController;
  chatController: ChatController;
  authenticate: RequestHandler;
  joinLimiter: RequestHandler;
}): Router {
  const router = Router();
  router.use(input.authenticate);
  router.post('/', asyncHandler(input.controller.create));
  router.post(
    '/join',
    input.joinLimiter,
    validate({ body: joinHomeBodySchema }),
    asyncHandler(input.controller.join),
  );
  router.get('/current', asyncHandler(input.controller.current));
  router.delete('/current', asyncHandler(input.controller.unlink));
  router.post('/current/presence', asyncHandler(input.controller.presence));
  router.patch(
    '/current/distance',
    validate({ body: distanceBodySchema }),
    asyncHandler(input.controller.distance),
  );
  router.put(
    '/current/mood',
    validate({ body: moodBodySchema }),
    asyncHandler(input.controller.mood),
  );
  router.get('/current/location', asyncHandler(input.controller.locationView));
  router.put(
    '/current/location',
    validate({ body: locationBodySchema }),
    asyncHandler(input.controller.reportLocation),
  );
  router.delete('/current/location', asyncHandler(input.controller.stopLocationSharing));
  router.get('/current/partner-weather', asyncHandler(input.controller.partnerWeather));
  router.get('/current/my-weather', asyncHandler(input.controller.myWeather));
  router.get('/current/battery', asyncHandler(input.controller.batteryView));
  router.put(
    '/current/battery',
    validate({ body: batteryBodySchema }),
    asyncHandler(input.controller.reportBattery),
  );
  router.get('/current/decide', asyncHandler(input.controller.decideView));
  router.post(
    '/current/decide/ideas',
    validate({ body: decisionTitleBodySchema }),
    asyncHandler(input.controller.addDecideIdea),
  );
  router.delete(
    '/current/decide/ideas/:ideaId',
    validate({ params: decisionIdeaParamsSchema }),
    asyncHandler(input.controller.deleteDecideIdea),
  );
  router.post(
    '/current/decide/ask',
    validate({ body: decisionAskBodySchema }),
    asyncHandler(input.controller.askDecide),
  );
  router.post('/current/decide/accept', asyncHandler(input.controller.acceptDecide));
  router.post('/current/decide/spin', asyncHandler(input.controller.spinDecide));
  router.post('/current/decide/reset', asyncHandler(input.controller.resetDecide));
  router.post('/current/decide/fresh', asyncHandler(input.controller.freshDecide));
  router.get(
    '/current/decide/history',
    validate({ query: decisionHistoryQuerySchema }),
    asyncHandler(input.controller.decideHistory),
  );
  router.get('/current/watch-party', asyncHandler(input.controller.watchPartyView));
  router.put(
    '/current/watch-party/show',
    validate({ body: watchShowBodySchema }),
    asyncHandler(input.controller.setWatchShow),
  );
  router.post(
    '/current/watch-party/ready',
    validate({ body: watchReadyBodySchema }),
    asyncHandler(input.controller.setWatchReady),
  );
  router.post('/current/watch-party/start', asyncHandler(input.controller.startWatchCountdown));
  router.post('/current/watch-party/reset', asyncHandler(input.controller.resetWatchParty));
  router.get('/current/trivia', asyncHandler(input.controller.triviaView));
  router.post(
    '/current/trivia/start',
    validate({ body: triviaStartBodySchema }),
    asyncHandler(input.controller.startTrivia),
  );
  router.post(
    '/current/trivia/questions',
    validate({ body: triviaQuestionBodySchema }),
    asyncHandler(input.controller.createTriviaQuestion),
  );
  router.post(
    '/current/trivia/answer',
    validate({ body: triviaAnswerBodySchema }),
    asyncHandler(input.controller.answerTrivia),
  );
  router.post('/current/trivia/next', asyncHandler(input.controller.nextTrivia));
  router.post('/current/trivia/reset', asyncHandler(input.controller.resetTrivia));
  router.get('/current/telepathy', asyncHandler(input.controller.telepathyView));
  router.post(
    '/current/telepathy/start',
    validate({ body: telepathyStartBodySchema }),
    asyncHandler(input.controller.startTelepathy),
  );
  router.post(
    '/current/telepathy/submit',
    validate({ body: telepathySubmitBodySchema }),
    asyncHandler(input.controller.submitTelepathy),
  );
  router.post('/current/telepathy/next', asyncHandler(input.controller.nextTelepathy));
  router.post('/current/telepathy/reset', asyncHandler(input.controller.resetTelepathy));
  router.get('/current/scratch', asyncHandler(input.controller.scratchView));
  router.get('/current/scratch/history', asyncHandler(input.controller.scratchHistory));
  router.post('/current/scratch/deal', asyncHandler(input.controller.dealScratch));
  router.post('/current/scratch/daily', asyncHandler(input.controller.dealDailyScratch));
  router.post(
    '/current/scratch/custom',
    validate({ body: scratchCustomBodySchema }),
    asyncHandler(input.controller.createPartnerScratch),
  );
  router.post(
    '/current/scratch/occasion',
    validate({ body: scratchOccasionBodySchema }),
    asyncHandler(input.controller.dealOccasionScratch),
  );
  router.post(
    '/current/scratch/progress',
    validate({ body: scratchPercentBodySchema }),
    asyncHandler(input.controller.reportScratchProgress),
  );
  router.post(
    '/current/scratch/reveal',
    validate({ body: scratchPercentBodySchema }),
    asyncHandler(input.controller.revealScratch),
  );
  router.post(
    '/current/scratch/foil',
    validate({ body: scratchFoilBodySchema }),
    asyncHandler(input.controller.setScratchFoil),
  );
  router.post('/current/scratch/reset', asyncHandler(input.controller.resetScratch));
  router.post('/current/scratch/fresh', asyncHandler(input.controller.freshScratch));
  router.post(
    '/current/scratch/birthday',
    validate({ body: scratchBirthdayBodySchema }),
    asyncHandler(input.controller.setScratchBirthday),
  );
  router.get('/current/split-snap', asyncHandler(input.controller.splitSnapView));
  router.post(
    '/current/split-snap/start',
    validate({ body: splitSnapStartBodySchema }),
    asyncHandler(input.controller.startSplitSnap),
  );
  router.post(
    '/current/split-snap/submit',
    validate({ body: splitSnapSubmitBodySchema }),
    asyncHandler(input.controller.submitSplitSnap),
  );
  router.post('/current/split-snap/reset', asyncHandler(input.controller.resetSplitSnap));
  router.get('/current/split-snap/timeline', asyncHandler(input.controller.splitSnapTimeline));
  router.get('/current/split-snap/vault', asyncHandler(input.controller.splitSnapVault));
  router.post(
    '/current/split-snap/memories/:memoryId/vault',
    validate({ params: splitSnapMemoryParamsSchema, body: splitSnapVaultBodySchema }),
    asyncHandler(input.controller.setSplitSnapVault),
  );
  router.get('/current/codraw', asyncHandler(input.controller.coDrawView));
  router.post(
    '/current/codraw/stroke',
    validate({ body: codrawStrokeBodySchema }),
    asyncHandler(input.controller.addCoDrawStroke),
  );
  router.post('/current/codraw/undo', asyncHandler(input.controller.undoCoDrawStroke));
  router.post('/current/codraw/clear', asyncHandler(input.controller.clearCoDraw));
  router.get('/current/wishlist', asyncHandler(input.controller.wishlistView));
  router.get(
    '/current/wishlist/random',
    validate({ query: wishRandomQuerySchema }),
    asyncHandler(input.controller.randomWish),
  );
  router.post(
    '/current/wishlist/wishes',
    validate({ body: wishCreateBodySchema }),
    asyncHandler(input.controller.createWish),
  );
  router.get(
    '/current/wishlist/wishes/:wishId',
    validate({ params: wishParamsSchema }),
    asyncHandler(input.controller.wishDetail),
  );
  router.patch(
    '/current/wishlist/wishes/:wishId',
    validate({ params: wishParamsSchema, body: wishUpdateBodySchema }),
    asyncHandler(input.controller.updateWish),
  );
  router.delete(
    '/current/wishlist/wishes/:wishId',
    validate({ params: wishParamsSchema }),
    asyncHandler(input.controller.deleteWish),
  );
  router.patch(
    '/current/wishlist/wishes/:wishId/status',
    validate({ params: wishParamsSchema, body: wishStatusBodySchema }),
    asyncHandler(input.controller.changeWishStatus),
  );
  router.post(
    '/current/wishlist/wishes/:wishId/reactions',
    validate({ params: wishParamsSchema, body: wishReactionBodySchema }),
    asyncHandler(input.controller.reactToWish),
  );
  router.delete(
    '/current/wishlist/wishes/:wishId/reactions',
    validate({ params: wishParamsSchema }),
    asyncHandler(input.controller.removeWishReaction),
  );
  router.post(
    '/current/wishlist/wishes/:wishId/comments',
    validate({ params: wishParamsSchema, body: wishCommentBodySchema }),
    asyncHandler(input.controller.commentOnWish),
  );
  router.delete(
    '/current/wishlist/wishes/:wishId/comments/:commentId',
    validate({ params: wishCommentParamsSchema }),
    asyncHandler(input.controller.deleteWishComment),
  );
  router.post(
    '/current/wishlist/matches/:matchId/confirm',
    validate({ params: wishMatchParamsSchema }),
    asyncHandler(input.controller.confirmWishMatch),
  );
  router.post(
    '/current/wishlist/matches/:matchId/dismiss',
    validate({ params: wishMatchParamsSchema }),
    asyncHandler(input.controller.dismissWishMatch),
  );
  router.post(
    '/current/wishlist/wishes/:wishId/surprise',
    validate({ params: wishParamsSchema, body: wishSurpriseBodySchema }),
    asyncHandler(input.controller.planWishSurprise),
  );
  router.patch(
    '/current/wishlist/wishes/:wishId/surprise',
    validate({ params: wishParamsSchema, body: wishSurpriseBodySchema }),
    asyncHandler(input.controller.planWishSurprise),
  );
  router.delete(
    '/current/wishlist/wishes/:wishId/surprise',
    validate({ params: wishParamsSchema }),
    asyncHandler(input.controller.endWishSurprise),
  );
  router.post(
    '/current/wishlist/wishes/:wishId/complete',
    validate({ params: wishParamsSchema, body: wishCompleteBodySchema }),
    asyncHandler(input.controller.completeWish),
  );
  router.post(
    '/current/wishlist/wishes/:wishId/plan',
    validate({ params: wishParamsSchema, body: wishPlanBodySchema }),
    asyncHandler(input.controller.planWishDate),
  );
  router.get(
    '/current/memory-map',
    validate({ query: mapMemoryQuerySchema }),
    asyncHandler(input.controller.memoryMapView),
  );
  router.get(
    '/current/memory-map/timeline',
    validate({ query: mapTimelineQuerySchema }),
    asyncHandler(input.controller.memoryMapTimeline),
  );
  router.get(
    '/current/memory-map/relive',
    validate({ query: mapReliveQuerySchema }),
    asyncHandler(input.controller.memoryMapRelive),
  );
  router.get(
    '/current/memory-map/places/search',
    validate({ query: mapPlaceSearchQuerySchema }),
    asyncHandler(input.controller.searchMapPlaces),
  );
  router.get(
    '/current/memory-map/places/reverse',
    validate({ query: mapPlaceReverseQuerySchema }),
    asyncHandler(input.controller.reverseMapPlace),
  );
  router.patch(
    '/current/memory-map/prefs',
    validate({ body: mapPrefsBodySchema }),
    asyncHandler(input.controller.updateMapMemoryPrefs),
  );
  router.post(
    '/current/memory-map/memories',
    validate({ body: mapMemoryCreateBodySchema }),
    asyncHandler(input.controller.createMapMemory),
  );
  router.get(
    '/current/memory-map/memories/:memoryId',
    validate({ params: mapMemoryParamsSchema }),
    asyncHandler(input.controller.mapMemoryDetail),
  );
  router.patch(
    '/current/memory-map/memories/:memoryId',
    validate({ params: mapMemoryParamsSchema, body: mapMemoryUpdateBodySchema }),
    asyncHandler(input.controller.updateMapMemory),
  );
  router.delete(
    '/current/memory-map/memories/:memoryId',
    validate({ params: mapMemoryParamsSchema }),
    asyncHandler(input.controller.deleteMapMemory),
  );
  router.post(
    '/current/memory-map/memories/:memoryId/media',
    validate({ params: mapMemoryParamsSchema, body: mapMemoryMediaBodySchema }),
    asyncHandler(input.controller.addMapMemoryMedia),
  );
  router.post(
    '/current/memory-map/journeys',
    validate({ body: mapJourneyWriteBodySchema }),
    asyncHandler(input.controller.createMapJourney),
  );
  router.patch(
    '/current/memory-map/journeys/:journeyId',
    validate({ params: mapJourneyParamsSchema, body: mapJourneyUpdateBodySchema }),
    asyncHandler(input.controller.updateMapJourney),
  );
  router.delete(
    '/current/memory-map/journeys/:journeyId',
    validate({ params: mapJourneyParamsSchema }),
    asyncHandler(input.controller.deleteMapJourney),
  );
  router.get('/current/capsules', asyncHandler(input.controller.capsuleView));
  router.post(
    '/current/capsules',
    validate({ body: capsuleCreateBodySchema }),
    asyncHandler(input.controller.createCapsule),
  );
  router.post(
    '/current/capsules/:capsuleId/open',
    validate({ params: capsuleParamsSchema }),
    asyncHandler(input.controller.openCapsule),
  );
  router.delete(
    '/current/capsules/:capsuleId',
    validate({ params: capsuleParamsSchema }),
    asyncHandler(input.controller.deleteCapsule),
  );
  router.get('/current/moments', asyncHandler(input.controller.momentView));
  router.post(
    '/current/moments',
    validate({ body: momentCreateBodySchema }),
    asyncHandler(input.controller.createMoment),
  );
  router.post(
    '/current/moments/occasions',
    validate({ body: customOccasionBodySchema }),
    asyncHandler(input.controller.createCustomOccasion),
  );
  router.delete(
    '/current/moments/occasions/:occasionId',
    validate({ params: customOccasionParamsSchema }),
    asyncHandler(input.controller.deleteCustomOccasion),
  );
  router.put(
    '/current/moments/:momentId/response',
    validate({ params: momentParamsSchema, body: momentResponseBodySchema }),
    asyncHandler(input.controller.respondToMoment),
  );
  router.delete(
    '/current/moments/:momentId',
    validate({ params: momentParamsSchema }),
    asyncHandler(input.controller.deleteMoment),
  );
  router.get(
    '/current/memories',
    validate({ query: listMemoriesQuerySchema }),
    asyncHandler(input.controller.listMemories),
  );
  router.post(
    '/current/memories',
    validate({ body: createMemoryBodySchema }),
    asyncHandler(input.controller.createMemory),
  );
  router.post(
    '/current/media/upload-ticket',
    validate({ body: snapUploadBodySchema }),
    asyncHandler(input.controller.createSnapUpload),
  );
  router.post(
    '/current/memories/:memoryId/reaction',
    validate({ params: memoryParamsSchema, body: reactionBodySchema }),
    asyncHandler(input.controller.react),
  );
  router.get('/current/question', asyncHandler(input.controller.question));
  router.post(
    '/current/question/answers',
    validate({ body: answerBodySchema }),
    asyncHandler(input.controller.answer),
  );
  router.put(
    '/current/meetup',
    validate({ body: meetupBodySchema }),
    asyncHandler(input.controller.meetup),
  );
  router.get('/current/milestones', asyncHandler(input.controller.listMilestones));
  router.post(
    '/current/milestones',
    validate({ body: milestoneBodySchema }),
    asyncHandler(input.controller.createMilestone),
  );
  router.get('/current/chat', asyncHandler(input.chatController.summary));
  router.get(
    '/current/chat/messages',
    validate({ query: chatHistoryQuerySchema }),
    asyncHandler(input.chatController.history),
  );
  router.post(
    '/current/chat/messages',
    validate({ body: chatSendBodySchema }),
    asyncHandler(input.chatController.send),
  );
  router.post(
    '/current/chat/read',
    validate({ body: chatReadBodySchema }),
    asyncHandler(input.chatController.markRead),
  );
  router.patch(
    '/current/chat/messages/:messageId',
    validate({ params: chatMessageParamsSchema, body: chatEditBodySchema }),
    asyncHandler(input.chatController.edit),
  );
  router.delete(
    '/current/chat/messages/:messageId',
    validate({ params: chatMessageParamsSchema }),
    asyncHandler(input.chatController.remove),
  );
  return router;
}
