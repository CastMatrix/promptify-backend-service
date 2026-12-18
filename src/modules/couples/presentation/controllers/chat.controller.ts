import type { Request, Response } from 'express';
import { AuthenticationError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type {
  DeleteChatMessage,
  EditChatMessage,
  GetChatSummary,
  ListChatMessages,
  MarkChatRead,
  SendChatMessage,
} from '@/modules/couples/application/use-cases/chat';
import type {
  ChatEditBody,
  ChatHistoryQuery,
  ChatMessageParams,
  ChatReadBody,
  ChatSendBody,
} from '@/modules/couples/presentation/validators/couple.validators';

/**
 * REST side of partner chat. The realtime gateway offers the same
 * operations over sockets; both paths land in the same use cases, so
 * participant checks and delivery semantics never diverge.
 */
export class ChatController {
  constructor(
    private readonly dependencies: {
      sendMessage: SendChatMessage;
      listMessages: ListChatMessages;
      getSummary: GetChatSummary;
      markRead: MarkChatRead;
      editMessage: EditChatMessage;
      deleteMessage: DeleteChatMessage;
    },
  ) {}

  summary = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const summary = await this.dependencies.getSummary.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Chat summary fetched successfully', data: summary });
  };

  history = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = req.validated?.query as ChatHistoryQuery;
    const history = await this.dependencies.listMessages.execute({
      userId: auth.userId,
      beforeMessageId: query.before ?? null,
      limit: query.limit,
    });
    sendSuccess(res, { message: 'Chat history fetched successfully', data: history });
  };

  send = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ChatSendBody;
    const result = await this.dependencies.sendMessage.execute({
      userId: auth.userId,
      bodyText: body.body,
      clientId: body.clientId ?? null,
      mediaType: body.mediaType,
      mediaKey: body.mediaKey,
      voiceDurationMs: body.voiceDurationMs,
    });
    sendSuccess(res, {
      status: result.duplicate ? 200 : 201,
      message: 'Message sent successfully',
      data: result,
    });
  };

  markRead = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ChatReadBody;
    const result = await this.dependencies.markRead.execute({
      userId: auth.userId,
      upToMessageId: body.upToMessageId ?? null,
    });
    sendSuccess(res, { message: 'Messages marked as read', data: result });
  };

  edit = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as ChatMessageParams;
    const body = req.validated?.body as ChatEditBody;
    const message = await this.dependencies.editMessage.execute({
      userId: auth.userId,
      messageId: params.messageId,
      bodyText: body.body,
    });
    sendSuccess(res, { message: 'Message updated successfully', data: message });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as ChatMessageParams;
    const message = await this.dependencies.deleteMessage.execute({
      userId: auth.userId,
      messageId: params.messageId,
    });
    sendSuccess(res, { message: 'Message deleted successfully', data: message });
  };

  private requireAuth(req: Request): { userId: string } {
    const userId = req.auth?.userId;
    if (!userId) {
      throw new AuthenticationError('Authentication required');
    }
    return { userId };
  }
}
