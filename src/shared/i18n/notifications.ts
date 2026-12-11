import i18next from 'i18next';

import { normalizeLocale } from './locales';

/**
 * Localized push-notification copy. Every template is rendered in the
 * RECIPIENT's stored language, so partners with different preferences
 * each receive notifications in their own language.
 *
 * Keys are flat dot paths under the `notifications` namespace.
 */
const resources = {
  en: {
    notifications: {
      'fallback.partnerName': 'Your partner',
      'chat.received': '{{name}} sent you a message',
      'record.received.title': '{{name}} sent you a record',
      'record.received.body': '"{{title}}" is waiting on your turntable.',
      'record.playing.title': '{{name}} is playing a record for you',
      'record.playing.body': 'Join "{{title}}" and listen together.',
      'home.unlinkedTitle': 'Your shared home was unlinked',
      'home.unlinkedBody': 'You can start a new home or join one with an invite code.',
      'haptic.heartbeat.title': '{{name}} sent you a Heartbeat 💓',
      'haptic.heartbeat.body': "I'm thinking about you.",
      'haptic.kiss.title': '{{name}} sent you a Kiss 😘',
      'haptic.kiss.body': 'Sending you a kiss.',
      'haptic.hug.title': '{{name}} sent you a Hug 🫂',
      'haptic.hug.body': "Imagine I'm hugging you.",
      'haptic.miss_you.title': '{{name}} sent you a Miss You 🥺',
      'haptic.miss_you.body': 'I wish you were here.',
      'haptic.love_you.title': '{{name}} sent you a Love You ❤️',
      'haptic.love_you.body': 'I love you.',
      'haptic.good_night.title': '{{name}} sent you a Good Night 🌙',
      'haptic.good_night.body': 'Sleep well. I am here.',
      'haptic.gentle_touch.title': '{{name}} sent you a Gentle Touch ✨',
      'haptic.gentle_touch.body': 'Sending you a little touch.',
      'haptic.reassurance.title': '{{name}} sent you a Reassurance 🕊️',
      'haptic.reassurance.body': 'You are safe. I am with you.',
    },
  },
  ta: {
    notifications: {
      'fallback.partnerName': 'உங்கள் துணைவர்',
      'chat.received': '{{name}} உங்களுக்கு ஒரு செய்தி அனுப்பினார்',
      'record.received.title': '{{name}} உங்களுக்கு ஒரு பதிவை அனுப்பினார்',
      'record.received.body': '"{{title}}" உங்கள் டர்ன்டேபிளில் காத்திருக்கிறது.',
      'record.playing.title': '{{name}} உங்களுக்காக ஒரு பதிவை இசைக்கிறார்',
      'record.playing.body': '"{{title}}" உடன் சேர்ந்து கேளுங்கள்.',
      'home.unlinkedTitle': 'உங்கள் பகிரப்பட்ட இல்லத்தின் இணைப்பு நீக்கப்பட்டது',
      'home.unlinkedBody': 'நீங்கள் புதிய இல்லத்தைத் தொடங்கலாம் அல்லது அழைப்புக் குறியீட்டால் ஒன்றில் சேரலாம்.',
      'haptic.heartbeat.title': '{{name}} உங்களுக்கு ஒரு இதயத்துடிப்பை அனுப்பினார் 💓',
      'haptic.heartbeat.body': 'நான் உங்களை நினைத்துக்கொண்டிருக்கிறேன்.',
      'haptic.kiss.title': '{{name}} உங்களுக்கு ஒரு முத்தம் அனுப்பினார் 😘',
      'haptic.kiss.body': 'உங்களுக்கு ஒரு முத்தம் அனுப்புகிறேன்.',
      'haptic.hug.title': '{{name}} உங்களுக்கு ஒரு அணைப்பை அனுப்பினார் 🫂',
      'haptic.hug.body': 'நான் உங்களை அணைத்துக்கொள்வது போல் கற்பனை செய்யுங்கள்.',
      'haptic.miss_you.title': '{{name}} உங்களை மிகவும் நினைக்கிறார் 🥺',
      'haptic.miss_you.body': 'நீங்கள் இங்கே இருக்க வேண்டும் என்று விரும்புகிறேன்.',
      'haptic.love_you.title': '{{name}} உங்களுக்கு அன்பை அனுப்பினார் ❤️',
      'haptic.love_you.body': 'நான் உங்களை நேசிக்கிறேன்.',
      'haptic.good_night.title': '{{name}} இனிய இரவு வாழ்த்துகளை அனுப்பினார் 🌙',
      'haptic.good_night.body': 'நன்றாகத் தூங்குங்கள். நான் இங்கே இருக்கிறேன்.',
      'haptic.gentle_touch.title': '{{name}} உங்களுக்கு ஒரு மென்மையான தொடுதலை அனுப்பினார் ✨',
      'haptic.gentle_touch.body': 'உங்களுக்கு ஒரு சிறிய தொடுதலை அனுப்புகிறேன்.',
      'haptic.reassurance.title': '{{name}} உங்களுக்கு ஆறுதலை அனுப்பினார் 🕊️',
      'haptic.reassurance.body': 'நீங்கள் பாதுகாப்பாக இருக்கிறீர்கள். நான் உங்களுடன் இருக்கிறேன்.',
    },
  },
  hi: {
    notifications: {
      'fallback.partnerName': 'आपके साथी',
      'chat.received': '{{name}} ने आपको एक संदेश भेजा',
      'record.received.title': '{{name}} ने आपको एक रिकॉर्ड भेजा',
      'record.received.body': '"{{title}}" आपके टर्नटेबल पर इंतज़ार कर रहा है।',
      'record.playing.title': '{{name}} आपके लिए एक रिकॉर्ड बजा रहे हैं',
      'record.playing.body': '"{{title}}" के साथ सुनें।',
      'home.unlinkedTitle': 'आपका साझा घर अनलिंक किया गया',
      'home.unlinkedBody': 'आप एक नया घर शुरू कर सकते हैं या आमंत्रण कोड से किसी में शामिल हो सकते हैं।',
      'haptic.heartbeat.title': '{{name}} ने आपको एक दिल की धड़कन भेजी 💓',
      'haptic.heartbeat.body': 'आपकी याद आ रही है।',
      'haptic.kiss.title': '{{name}} ने आपको एक चुंबन भेजा 😘',
      'haptic.kiss.body': 'आपके लिए एक चुंबन भेजा है।',
      'haptic.hug.title': '{{name}} ने आपको गले लगाया 🫂',
      'haptic.hug.body': 'मान लीजिए मैं आपके पास हूँ।',
      'haptic.miss_you.title': '{{name}} आपको बहुत याद कर रहे हैं 🥺',
      'haptic.miss_you.body': 'काश आप यहाँ होते।',
      'haptic.love_you.title': '{{name}} ने आपको प्यार भेजा ❤️',
      'haptic.love_you.body': 'मैं आपसे प्यार करता हूँ।',
      'haptic.good_night.title': '{{name}} ने शुभ रात्रि की कामना की 🌙',
      'haptic.good_night.body': 'अच्छे से सोइए। मैं यहीं हूँ।',
      'haptic.gentle_touch.title': '{{name}} ने आपको एक कोमल स्पर्श भेजा ✨',
      'haptic.gentle_touch.body': 'आपके लिए एक छोटा सा स्पर्श।',
      'haptic.reassurance.title': '{{name}} ने आपको आश्वासन भेजा 🕊️',
      'haptic.reassurance.body': 'आप सुरक्षित हैं। मैं आपके साथ हूँ।',
    },
  },
} as const;

const instance = i18next.createInstance();
void instance.init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  ns: ['notifications'],
  defaultNS: 'notifications',
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Render a notification template in the recipient's locale. */
export function notificationText(
  locale: string | null | undefined,
  key: string,
  params: Record<string, string> = {},
): string {
  return instance.t(key, {
    lng: normalizeLocale(locale),
    ns: 'notifications',
    ...params,
  });
}

/**
 * Grapheme-safe preview truncation: cuts on user-perceived character
 * boundaries so combining marks (Tamil/Hindi vowel signs, emoji ZWJ
 * sequences) are never split in half.
 */
export function truncatePreview(text: string, maxGraphemes = 120): string {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const segments = [...segmenter.segment(text)];
  if (segments.length <= maxGraphemes) {
    return text;
  }
  const kept = segments
    .slice(0, maxGraphemes - 1)
    .map((part) => part.segment)
    .join('');
  return `${kept}…`;
}
