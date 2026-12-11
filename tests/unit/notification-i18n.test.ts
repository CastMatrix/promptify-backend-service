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
  });

  it('renders per-pattern haptic templates', () => {
    expect(notificationText('en', 'haptic.hug.title', { name: 'Asha' })).toBe(
      'Asha sent you a Hug 🫂',
    );
    expect(notificationText('en', 'haptic.hug.body')).toBe("Imagine I'm hugging you.");
    expect(notificationText('ta', 'haptic.hug.body')).toContain('அணைத்து');
    expect(notificationText('hi', 'haptic.love_you.body')).toContain('प्यार');
  });

  it('normalizes region variants and falls back to English', () => {
    expect(normalizeLocale('ta-IN')).toBe('ta');
    expect(normalizeLocale('HI_in')).toBe('hi');
    expect(normalizeLocale('fr')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
    expect(notificationText('fr-FR', 'chat.received', { name: 'Asha' })).toBe(
      'Asha sent you a message',
    );
    expect(notificationText(null, 'fallback.partnerName')).toBe('Your partner');
    expect(notificationText('ta', 'fallback.partnerName')).toBe('உங்கள் துணைவர்');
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
