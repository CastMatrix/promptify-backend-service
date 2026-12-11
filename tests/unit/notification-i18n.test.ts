import { notificationText, truncatePreview } from '@/shared/i18n/notifications';
import { normalizeLocale } from '@/shared/i18n/locales';

describe('notificationText', () => {
  it('renders chat copy in the recipient language', () => {
    expect(notificationText('en', 'chat.received', { name: 'Asha' })).toBe(
      'Asha sent you a message',
    );
    expect(notificationText('ta', 'chat.received', { name: 'Asha' })).toContain('Asha');
    expect(notificationText('ta', 'chat.received', { name: 'Asha' })).toContain('செய்தி');
    expect(notificationText('hi', 'chat.received', { name: 'Asha' })).toContain('संदेश');
    expect(notificationText('es', 'chat.received', { name: 'Asha' })).toContain('mensaje');
    expect(notificationText('ml', 'chat.received', { name: 'Asha' })).toContain('സന്ദേശം');
    expect(notificationText('te', 'chat.received', { name: 'Asha' })).toContain('సందేశం');
    expect(notificationText('kn', 'chat.received', { name: 'Asha' })).toContain('ಸಂದೇಶ');
    expect(notificationText('zh', 'chat.received', { name: 'Asha' })).toContain('消息');
    expect(notificationText('ja', 'chat.received', { name: 'Asha' })).toContain('メッセージ');
  });

  it('renders per-pattern haptic templates', () => {
    expect(notificationText('en', 'haptic.hug.title', { name: 'Asha' })).toBe(
      'Asha sent you a Hug 🫂',
    );
    expect(notificationText('en', 'haptic.hug.body')).toBe("Imagine I'm hugging you.");
    expect(notificationText('ta', 'haptic.hug.body')).toContain('அணைத்து');
    expect(notificationText('hi', 'haptic.love_you.body')).toContain('प्यार');
    expect(notificationText('es', 'haptic.love_you.body')).toContain('amo');
    expect(notificationText('ml', 'haptic.love_you.body')).toContain('സ്നേഹിക്കുന്നു');
    expect(notificationText('te', 'haptic.love_you.body')).toContain('ప్రేమిస్తున్నాను');
    expect(notificationText('kn', 'haptic.love_you.body')).toContain('ಪ್ರೀತಿಸುತ್ತೇನೆ');
    expect(notificationText('zh', 'haptic.love_you.body')).toContain('我爱你');
    expect(notificationText('ja', 'haptic.love_you.body')).toContain('大好き');
  });

  it('normalizes region variants and falls back to English', () => {
    expect(normalizeLocale('ta-IN')).toBe('ta');
    expect(normalizeLocale('HI_in')).toBe('hi');
    expect(normalizeLocale('es-MX')).toBe('es');
    expect(normalizeLocale('ml-IN')).toBe('ml');
    expect(normalizeLocale('te-IN')).toBe('te');
    expect(normalizeLocale('kn-IN')).toBe('kn');
    expect(normalizeLocale('zh-CN')).toBe('zh');
    expect(normalizeLocale('ja-JP')).toBe('ja');
    expect(normalizeLocale('fr')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
    expect(notificationText('fr-FR', 'chat.received', { name: 'Asha' })).toBe(
      'Asha sent you a message',
    );
    expect(notificationText(null, 'fallback.partnerName')).toBe('Your partner');
    expect(notificationText('ta', 'fallback.partnerName')).toBe('உங்கள் துணைவர்');
    expect(notificationText('es', 'fallback.partnerName')).toBe('Tu pareja');
    expect(notificationText('ml', 'fallback.partnerName')).toBe('നിങ്ങളുടെ പങ്കാളി');
    expect(notificationText('te', 'fallback.partnerName')).toBe('మీ భాగస్వామి');
    expect(notificationText('kn', 'fallback.partnerName')).toBe('ನಿಮ್ಮ ಸಂಗಾತಿ');
    expect(notificationText('zh', 'fallback.partnerName')).toBe('你的伴侣');
    expect(notificationText('ja', 'fallback.partnerName')).toBe('パートナー');
  });

  it('renders mood copy with translated labels', () => {
    expect(notificationText('en', 'mood.updated.title', { name: 'Asha' })).toBe(
      'Asha updated their mood',
    );
    expect(notificationText('en', 'mood.updated.body', { emoji: '😴', label: 'Sleepy' })).toBe(
      '😴 Sleepy',
    );
    expect(notificationText('ta', 'mood.label.busy')).toContain('பிஸி');
    expect(notificationText('hi', 'mood.label.busy')).toContain('व्यस्त');
    expect(notificationText('es', 'mood.label.busy')).toContain('cupado');
    expect(notificationText('ml', 'mood.label.sleepy')).toContain('ഉറക്കം');
    expect(notificationText('te', 'mood.label.eating')).toContain('తింటున్నాను');
    expect(notificationText('kn', 'mood.label.busy')).toContain('ಬ್ಯುಸಿ');
    expect(notificationText('zh', 'mood.label.missU')).toContain('想你了');
    expect(notificationText('ja', 'mood.label.missU')).toContain('会いたい');
  });

  it('renders snap copy in every supported language', () => {
    expect(notificationText('en', 'snap.received.title', { name: 'Asha' })).toBe(
      'Asha sent you a snap',
    );
    expect(notificationText('ta', 'snap.received.title', { name: 'Asha' })).toContain('புகைப்படம்');
    expect(notificationText('es', 'snap.received.body')).toContain('foto');
    expect(notificationText('ml', 'snap.received.title', { name: 'Asha' })).toContain('ഫോട്ടോ');
    expect(notificationText('te', 'snap.received.body')).toContain('ఫోటోను');
    expect(notificationText('kn', 'snap.received.title', { name: 'Asha' })).toContain('ಫೋಟೋ');
    expect(notificationText('zh', 'snap.received.title', { name: 'Asha' })).toContain('照片');
    expect(notificationText('ja', 'snap.received.title', { name: 'Asha' })).toContain('写真');
  });
});

describe('truncatePreview', () => {
  it('leaves short text untouched', () => {
    expect(truncatePreview('hello')).toBe('hello');
  });

  it('truncates on grapheme boundaries without splitting clusters', () => {
    const body = 'வணக்கம்'.repeat(40); // 7 graphemes x 40 = 280
    const out = truncatePreview(body);
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const graphemes = [...segmenter.segment(out)];
    expect(graphemes).toHaveLength(120);
    expect(graphemes[graphemes.length - 1]?.segment).toBe('…');
    expect(out.startsWith('வணக்கம்')).toBe(true);
  });

  it('keeps emoji sequences intact', () => {
    const body = '❤️'.repeat(200);
    const out = truncatePreview(body);
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    expect([...segmenter.segment(out)]).toHaveLength(120);
  });
});
