import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';
import type { ChatMessageRecord, ConversationRecord } from '@/modules/couples/domain/chat';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { ChatRepository } from '@/modules/couples/domain/repositories/chat-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  CHAT_DELETED_EVENT,
  CHAT_EDITED_EVENT,
  CHAT_READ_EVENT,
  CHAT_RECEIVED_EVENT,
  DeleteChatMessage,
  EditChatMessage,
  GetChatSummary,
  ListChatMessages,
  MarkChatRead,
  SendChatMessage,
} from '@/modules/couples/application/use-cases/chat';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-11T10:00:00.000Z');

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

const pendingHome = {
  ...linkedHome,
  status: 'pending',
  invitedId: null,
} as unknown as HomeRecord;

class FakeChats implements ChatRepository {
  conversations = new Map<string, ConversationRecord>();
  messages: ChatMessageRecord[] = [];
  reads = new Map<string, Set<string>>();

  async findConversationByHomeId(homeId: string): Promise<ConversationRecord | null> {
    return [...this.conversations.values()].find((c) => c.homeId === homeId) ?? null;
  }
  async insertConversation(conversation: ConversationRecord): Promise<void> {
    this.conversations.set(conversation.id, conversation);
  }
  async findMessageByClientId(
    senderId: string,
    clientId: string,
  ): Promise<ChatMessageRecord | null> {
    return this.messages.find((m) => m.senderId === senderId && m.clientId === clientId) ?? null;
  }
  async findMessageById(
    conversationId: string,
    messageId: string,
  ): Promise<ChatMessageRecord | null> {
    return (
      this.messages.find((m) => m.id === messageId && m.conversationId === conversationId) ?? null
    );
  }
  async insertMessage(message: ChatMessageRecord): Promise<void> {
    this.messages.push(message);
  }
  async saveMessage(message: ChatMessageRecord): Promise<void> {
    const index = this.messages.findIndex((m) => m.id === message.id);
    if (index >= 0) {
      this.messages[index] = message;
    }
  }
  async listMessages(query: {
    conversationId: string;
    before?: { createdAt: Date; id: string };
    limit: number;
  }): Promise<ChatMessageRecord[]> {
    let rows = this.messages.filter((m) => m.conversationId === query.conversationId);
    if (query.before) {
      const { createdAt, id } = query.before;
      rows = rows.filter(
        (m) =>
          m.createdAt.getTime() < createdAt.getTime() ||
          (m.createdAt.getTime() === createdAt.getTime() && m.id < id),
      );
    }
    return rows
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
      .slice(0, query.limit);
  }
  async findLatestMessage(conversationId: string): Promise<ChatMessageRecord | null> {
    const rows = await this.listMessages({ conversationId, limit: 1 });
    return rows[0] ?? null;
  }
  async findReadMessageIds(conversationId: string, userId: string): Promise<Set<string>> {
    const ids = new Set<string>();
    for (const [messageId, readers] of this.reads) {
      const message = this.messages.find((m) => m.id === messageId);
      if (message?.conversationId === conversationId && readers.has(userId)) {
        ids.add(messageId);
      }
    }
    return ids;
  }
  async markMessagesRead(input: {
    conversationId: string;
    readerId: string;
    upTo: { createdAt: Date; id: string } | null;
  }): Promise<number> {
    let marked = 0;
    for (const message of this.messages) {
      if (message.conversationId !== input.conversationId) continue;
      if (message.senderId === input.readerId || message.deletedAt) continue;
      if (input.upTo) {
        const after =
          message.createdAt.getTime() > input.upTo.createdAt.getTime() ||
          (message.createdAt.getTime() === input.upTo.createdAt.getTime() &&
            message.id > input.upTo.id);
        if (after) continue;
      }
      const readers = this.reads.get(message.id) ?? new Set<string>();
      if (!readers.has(input.readerId)) {
        readers.add(input.readerId);
        this.reads.set(message.id, readers);
        marked += 1;
      }
    }
    return marked;
  }
  async unreadCount(conversationId: string, userId: string): Promise<number> {
    return this.messages.filter(
      (m) =>
        m.conversationId === conversationId &&
        m.senderId !== userId &&
        !m.deletedAt &&
        !this.reads.get(m.id)?.has(userId),
    ).length;
  }
  async deleteByHomeId(homeId: string): Promise<void> {
    const conversation = await this.findConversationByHomeId(homeId);
    if (!conversation) return;
    this.conversations.delete(conversation.id);
    this.messages = this.messages.filter((m) => m.conversationId !== conversation.id);
  }
}

function makeRig(options: { home: HomeRecord | null; partnerOnline: boolean }) {
  let online = options.partnerOnline;
  const chats = new FakeChats();
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const notifications: Array<{ userId: string; notification: unknown }> = [];
  const deps = {
    unitOfWork: {
      execute: async (fn: (ctx: unknown) => Promise<unknown>) => fn(undefined),
    } as unknown as UnitOfWork,
    couples: {
      findActiveForUser: async (userId: string) =>
        options.home && (userId === USER_A || userId === USER_B) ? options.home : null,
    } as unknown as CoupleRepository,
    chats,
    users: {
      findById: async (userId: string) => ({
        displayName: userId === USER_A ? 'Asha' : 'Ben',
      }),
    },
    publisher: {
      toHome: () => undefined,
      toUser: (userId: string, event: string, payload: unknown) => {
        sent.push({ userId, event, payload });
      },
    },
    presence: { isOnline: async () => online },
    notifier: {
      notify: async (userId: string, notification: unknown) => {
        notifications.push({ userId, notification });
      },
    },
  };
  return {
    chats,
    sent,
    notifications,
    setOnline: (value: boolean) => {
      online = value;
    },
    send: new SendChatMessage(deps),
    list: new ListChatMessages(deps),
    summary: new GetChatSummary(deps),
    markRead: new MarkChatRead(deps),
    edit: new EditChatMessage(deps),
    remove: new DeleteChatMessage(deps),
  };
}

const at = (ms: number) => new Date(NOW.getTime() + ms);

describe('SendChatMessage', () => {
  it('delivers live to the linked partner and syncs the sender', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });

    const result = await rig.send.execute({
      userId: USER_A,
      bodyText: '  hello love  ',
      clientId: 'c-1',
      now: NOW,
    });

    expect(result.delivered).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(result.message.body).toBe('hello love');
    expect(rig.sent).toHaveLength(2);
    expect(rig.sent[0]).toMatchObject({
      userId: USER_B,
      event: CHAT_RECEIVED_EVENT,
    });
    expect((rig.sent[0]!.payload as { senderId: string }).senderId).toBe(USER_A);
    expect(rig.sent[1]).toMatchObject({ userId: USER_A, event: CHAT_RECEIVED_EVENT });
    expect(rig.notifications).toHaveLength(0);
    expect(rig.chats.messages).toHaveLength(1);
  });

  it('pushes the partner when offline', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: false });

    const result = await rig.send.execute({
      userId: USER_A,
      bodyText: 'are you awake?',
      clientId: 'c-1',
      now: NOW,
    });

    expect(result.delivered).toBe(false);
    expect(rig.notifications).toEqual([
      {
        userId: USER_B,
        notification: {
          title: 'Asha sent you a message',
          body: 'are you awake?',
          data: { route: 'Chat' },
        },
      },
    ]);
  });

  it('is idempotent per client id', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });

    await rig.send.execute({ userId: USER_A, bodyText: 'hi', clientId: 'c-9', now: NOW });
    const again = await rig.send.execute({
      userId: USER_A,
      bodyText: 'hi',
      clientId: 'c-9',
      now: at(1000),
    });

    expect(again.duplicate).toBe(true);
    expect(rig.chats.messages).toHaveLength(1);
    expect(rig.sent).toHaveLength(2);
  });

  it('rejects empty bodies and users outside a linked home', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });
    await expect(
      rig.send.execute({ userId: USER_A, bodyText: '   ', now: NOW }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      rig.send.execute({ userId: USER_C, bodyText: 'hi', now: NOW }),
    ).rejects.toBeInstanceOf(NotFoundError);

    const pending = makeRig({ home: pendingHome, partnerOnline: true });
    await expect(
      pending.send.execute({ userId: USER_A, bodyText: 'hi', now: NOW }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});

describe('history, summary, and read receipts', () => {
  it('tracks unread counts and read receipts both ways', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: false });
    const first = await rig.send.execute({
      userId: USER_B,
      bodyText: 'one',
      clientId: 'b-1',
      now: NOW,
    });
    const second = await rig.send.execute({
      userId: USER_B,
      bodyText: 'two',
      clientId: 'b-2',
      now: at(1000),
    });

    const summaryA = await rig.summary.execute({ userId: USER_A });
    expect(summaryA.unreadCount).toBe(2);
    expect(summaryA.partnerName).toBe('Ben');
    expect(summaryA.lastMessage?.id).toBe(second.message.id);

    const historyA = await rig.list.execute({ userId: USER_A });
    expect(historyA.messages.map((m) => m.body)).toEqual(['one', 'two']);
    expect(historyA.unreadCount).toBe(2);

    const marked = await rig.markRead.execute({
      userId: USER_A,
      upToMessageId: second.message.id,
      now: at(2000),
    });
    expect(marked).toEqual({ unreadCount: 0, marked: 2 });
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: CHAT_READ_EVENT }),
    );

    const historyB = await rig.list.execute({ userId: USER_B });
    expect(historyB.messages.every((m) => m.read)).toBe(true);
    expect(first.message.id).toBeTruthy();
  });

  it('pages history with a cursor', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });
    for (let i = 0; i < 3; i += 1) {
      await rig.send.execute({
        userId: USER_A,
        bodyText: `m${i}`,
        clientId: `c-${i}`,
        now: at(i * 1000),
      });
    }
    const page1 = await rig.list.execute({ userId: USER_B, limit: 2 });
    expect(page1.messages.map((m) => m.body)).toEqual(['m1', 'm2']);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await rig.list.execute({
      userId: USER_B,
      beforeMessageId: page1.nextCursor,
      limit: 2,
    });
    expect(page2.messages.map((m) => m.body)).toEqual(['m0']);
    expect(page2.nextCursor).toBeNull();
  });

  it('returns an empty summary before the first message', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });
    const summary = await rig.summary.execute({ userId: USER_A });
    expect(summary).toMatchObject({
      conversationId: null,
      lastMessage: null,
      unreadCount: 0,
      partnerId: USER_B,
      partnerName: 'Ben',
      partnerOnline: true,
    });
  });
});

describe('edit and delete', () => {
  it('edits own messages within the window and broadcasts', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });
    const sentMessage = await rig.send.execute({
      userId: USER_A,
      bodyText: 'teh',
      clientId: 'c-1',
      now: NOW,
    });
    rig.sent.length = 0;

    const edited = await rig.edit.execute({
      userId: USER_A,
      messageId: sentMessage.message.id,
      bodyText: 'the',
      now: at(60_000),
    });
    expect(edited.body).toBe('the');
    expect(edited.edited).toBe(true);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: CHAT_EDITED_EVENT }),
    );

    await expect(
      rig.edit.execute({
        userId: USER_B,
        messageId: sentMessage.message.id,
        bodyText: 'hacked',
        now: at(61_000),
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      rig.edit.execute({
        userId: USER_A,
        messageId: sentMessage.message.id,
        bodyText: 'too late',
        now: at(16 * 60_000),
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('soft-deletes own messages into tombstones', async () => {
    const rig = makeRig({ home: linkedHome, partnerOnline: true });
    const sentMessage = await rig.send.execute({
      userId: USER_A,
      bodyText: 'oops',
      clientId: 'c-1',
      now: NOW,
    });

    await expect(
      rig.remove.execute({ userId: USER_B, messageId: sentMessage.message.id, now: at(1000) }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const tombstone = await rig.remove.execute({
      userId: USER_A,
      messageId: sentMessage.message.id,
      now: at(2000),
    });
    expect(tombstone.deleted).toBe(true);
    expect(tombstone.body).toBe('');
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: CHAT_DELETED_EVENT }),
    );

    const again = await rig.remove.execute({
      userId: USER_A,
      messageId: sentMessage.message.id,
      now: at(3000),
    });
    expect(again.deleted).toBe(true);

    const history = await rig.list.execute({ userId: USER_B });
    expect(history.messages[0]).toMatchObject({ deleted: true, body: '' });
    expect(history.unreadCount).toBe(0);
  });
});
