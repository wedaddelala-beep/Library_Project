/**
 * lib/gold-ui.tsx
 * عناصر واجهة موحّدة بلون البيج والذهبي:
 *  - Text      : بديل مباشر لـ Text في react-native، يستبدل الإيموجي الملوّنة تلقائياً بأيقونات ذهبية موحّدة.
 *  - GIcon     : أيقونة واحدة (يمكن استخدامها مباشرة).
 *  - LuxSwitch : زر تشغيل/إيقاف ON / OFF بنفس شكل الصورة المرجعية بألوان البيج والذهبي.
 *  - GOLD      : ألوان النظام الموحّدة.
 *
 * الأيقونات تأتي من @expo/vector-icons (المضمّنة مع Expo). وإن لم تتوفر لأي سبب،
 * تُعرض الإيموجي نفسها بصبغة ذهبية على الويب بدل أن يتعطل التطبيق.
 */
import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text as RNText, TextProps, View } from 'react-native';
import { GoldIcon, GOLD_ICONS } from '../components/icons';

export const GOLD = {
  bg: '#FFFFFF',          // خلفية الصفحات
  card: '#FCF9F3',        // بطاقات بيج فاتح جداً
  soft: '#F6EFE2',        // بيج فاتح
  softer: '#FBF6EC',
  border: '#EBE1CF',
  borderStrong: '#D9C7A3',
  gold: '#9C7638',
  goldLight: '#C4A258',
  goldDeep: '#6F552F',
  ink: '#967e60',
  muted: '#6B5D49',
  btn: '#F1E5CC',         // لون الأزرار (بيج)
  btnBorder: '#D6B76D',
  btnText: '#6B4E1E',
};

let MCI: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  MCI = require('@expo/vector-icons').MaterialCommunityIcons;
} catch (e) {
  MCI = null;
}

// الإيموجي أو الرمز  →  اسم الأيقونة في MaterialCommunityIcons
const MAP: Record<string, string> = {
  '👑': 'crown-outline', '📚': 'book-multiple-outline', '🎓': 'school-outline', '🔒': 'lock-outline',
  '🛡': 'shield-check-outline', '🔄': 'refresh', '👤': 'account-outline', '👥': 'account-group-outline',
  '📥': 'tray-arrow-down', '📤': 'tray-arrow-up', '📊': 'chart-box-outline', '📈': 'chart-line',
  '🏆': 'trophy-outline', '🧾': 'receipt-text-outline', '⬇': 'download-outline', '⬆': 'upload-outline',
  '🖨': 'printer-outline', '✅': 'check-circle-outline', '❌': 'close-circle-outline', '🔑': 'key-outline',
  '🧑\u200D💼': 'account-tie-outline', '🪪': 'card-account-details-outline', '✏': 'pencil-outline',
  '⛔': 'cancel', '✔': 'check', '✓': 'check', '✕': 'close', '✖': 'close', '🔐': 'lock-check-outline',
  '💾': 'content-save-outline', '⚠': 'alert-outline', '⏳': 'timer-sand', '🗂': 'folder-multiple-outline',
  '🌐': 'translate', '🏛': 'bank-outline', '📅': 'calendar-month-outline', '🗓': 'calendar-month-outline',
  '📖': 'book-open-page-variant-outline', '🗑': 'trash-can-outline', '🔁': 'swap-horizontal',
  '⭐': 'star', '🌟': 'star-four-points-outline', '✨': 'star-four-points-outline',
  '🎉': 'party-popper', '🕒': 'clock-outline', '📷': 'camera-outline', '🚪': 'logout',
  '🔍': 'magnify', '🖼': 'image-outline', '⚙': 'cog-outline', '📄': 'file-document-outline',
  '📁': 'folder-outline', '📂': 'folder-open-outline', '📱': 'cellphone', '📲': 'cellphone',
  '🖥': 'monitor', '♥': 'heart', '♡': 'heart-outline', '❤': 'heart', '🤍': 'heart-outline',
  '🟢': 'circle', '🔴': 'circle-outline', '🚀': 'rocket-launch-outline', '✉': 'email-outline',
  '📨': 'email-outline', '🔔': 'bell-outline', '📘': 'book-outline', '📌': 'pin-outline',
  '✋': 'hand-back-left-outline', '📰': 'newspaper-variant-outline', '💡': 'lightbulb-outline',
  '🎯': 'target', '🧬': 'dna', '🌿': 'leaf', '⚗': 'flask-outline', '💻': 'laptop', '🌍': 'earth',
  '🪨': 'terrain', '📐': 'triangle-outline', '🔬': 'microscope', '⚛': 'atom', '🦎': 'paw-outline',
  '🌱': 'sprout-outline', '🏠': 'home-outline', '🏫': 'domain', '➕': 'plus', '👋': 'hand-wave-outline',
  '★': 'star', '☆': 'star-outline',
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ربط الإيموجي بصور الأيقونات الذهبية ثلاثية الأبعاد (نفس صور التصميم المرجعي)
const IMG_MAP: Record<string, string> = {
  '📚': 'library-outline', '📖': 'book-outline', '📘': 'book-outline',
  '📁': 'albums-outline', '📂': 'albums-outline', '🗂': 'albums-outline',
  '🎓': 'school-outline', '🏆': 'star-outline', '👑': 'star-outline',
  '⭐': 'star', '🌟': 'star', '✨': 'star', '★': 'star', '☆': 'star-outline', '🎉': 'star',
  '📊': 'bar-chart-outline', '📈': 'bar-chart-outline', '📉': 'bar-chart-outline',
  '👤': 'person-outline', '👥': 'people-outline', '🧑\u200D💼': 'person-outline',
  '🪪': 'person-outline', '👋': 'person-outline',
  '📥': 'document-text-outline', '⬇': 'document-text-outline',
  '📤': 'document-text-outline', '⬆': 'document-text-outline',
  '🧾': 'document-text-outline', '📄': 'document-text-outline',
  '📰': 'document-text-outline', '💾': 'document-text-outline',
  '🖨': 'document-text-outline',
  '📝': 'create-outline', '✏': 'create-outline', '➕': 'create-outline',
  '📅': 'calendar-outline', '🗓': 'calendar-outline',
  '🕒': 'time-outline', '⏳': 'time-outline',
  '🌐': 'grid-outline', '🌍': 'grid-outline', '🏛': 'library-outline', '🏫': 'library-outline',
  '🏠': 'home-outline', '📍': 'bookmark-outline', '📌': 'bookmark-outline',
  '✉': 'notifications-outline', '📨': 'notifications-outline', '🔔': 'notifications-outline',
  '✅': 'checkmark-outline', '✔': 'checkmark-outline', '✓': 'checkmark-outline',
  '❌': 'close', '✕': 'close', '✖': 'close', '🗑': 'close', '⛔': 'close',
  '🔁': 'swap-horizontal-outline', '🔄': 'swap-horizontal-outline',
  '⚙': 'settings-outline', '🚪': 'log-out-outline', '🔍': 'search-outline',
  '🔒': 'checkmark-outline', '🔐': 'checkmark-outline', '🔑': 'checkmark-outline', '🛡': 'checkmark-outline',
  '📷': 'qr-code-outline', '📸': 'qr-code-outline', '🖼': 'albums-outline',
  '📱': 'qr-code-outline', '📲': 'qr-code-outline', '🖥': 'grid-outline', '💻': 'grid-outline',
  '⚠': 'alert-circle-outline', '💡': 'alert-circle-outline',
  '❤': 'heart-outline', '♥️': 'heart-outline', '♡': 'heart-outline', '🤍': 'heart-outline',
  '🟢': 'ellipse-outline', '🔴': 'ellipse-outline',
  '🧬': 'book-outline', '🌿': 'book-outline', '⚗': 'book-outline', '🪨': 'book-outline',
  '📐': 'book-outline', '🔬': 'book-outline', '⚛': 'book-outline', '🦎': 'book-outline',
  '🌱': 'book-outline', '🎯': 'star-outline', '🚀': 'star-outline', '✋': 'person-outline',
};
const KEYS = Array.from(new Set([...Object.keys(MAP), ...Object.keys(IMG_MAP)])).sort((a, b) => b.length - a.length);
const EMOJI_RE = new RegExp('(' + KEYS.map((k) => escape(k) + '\\uFE0F?').join('|') + ')', 'g');
const norm = (s: string) => s.replace(/\uFE0F/g, '');

const isLight = (c?: string) => {
  if (!c || typeof c !== 'string' || c[0] !== '#') return false;
  const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7);
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return false;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.88;
};

export function GIcon({ char, size = 16, color }: { char: string; size?: number; color?: string }) {
  const key = norm(char);
  const imgKey = IMG_MAP[key];
  if (imgKey && GOLD_ICONS[imgKey]) {
    const s = Math.round(size * 1.3);
    return <GoldIcon name={imgKey} size={s} color={color || GOLD.gold} />;
  }
  const name = MAP[key];
  const tint = color || GOLD.gold;
  if (MCI && name && (!MCI.glyphMap || MCI.glyphMap[name] !== undefined)) {
    return <MCI name={name} size={Math.round(size * 1.12)} color={tint} style={{ lineHeight: Math.round(size * 1.25) }} />;
  }
  const web: any = Platform.OS === 'web'
    ? { filter: 'grayscale(1) sepia(1) saturate(2.4) hue-rotate(-10deg) brightness(0.92)' }
    : {};
  return <RNText style={[{ fontSize: size }, web]}>{char}</RNText>;
}

function transform(children: any, size: number, color?: string): any {
  if (typeof children === 'string') {
    if (!children) return children;
    const parts = children.split(EMOJI_RE);
    if (parts.length === 1) return children;
    return parts.map((p, i) =>
      i % 2 === 1
        ? <GIcon key={i} char={p} size={size} color={color} />
        : p
          ? <React.Fragment key={i}>{p}</React.Fragment>
          : null
    );
  }
  if (Array.isArray(children)) {
    return React.Children.toArray(children).map((c: any, i) =>
      typeof c === 'string'
        ? <React.Fragment key={'s' + i}>{transform(c, size, color)}</React.Fragment>
        : c
    );
  }
  return children;
}

export const Text = React.forwardRef<RNText, TextProps>((props, ref) => {
  const { children, style, ...rest } = props as any;
  const flat: any = StyleSheet.flatten(style) || {};
  const size = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
  const color = isLight(flat.color) ? flat.color : undefined;
  return (
    <RNText ref={ref as any} style={style} {...rest}>
      {transform(children, size, color)}
    </RNText>
  );
});
Text.displayName = 'GoldText';

/** زر ON / OFF بنفس شكل الصورة: مسار بارز ناعم + مقبض أبيض دائري + كتابة محفورة. */
export function LuxSwitch({
  value, onPress, label, disabled,
}: { value: boolean; onPress: () => void; label?: string; disabled?: boolean }) {
  const W = 108, H = 46, K = 36, PAD = 5;
  const web: any = Platform.OS === 'web' ? { transitionProperty: 'left, background-color', transitionDuration: '180ms' } : {};
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          width: W, height: H, borderRadius: H / 2, flexShrink: 0, direction: 'ltr' as any,
          backgroundColor: value ? '#CDAA5E' : '#F4EFE6',
          borderWidth: 1.5, borderColor: value ? '#B18A4B' : '#DCD3C2',
          shadowColor: '#8A6A33', shadowOpacity: value ? 0.22 : 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 3 },
          elevation: 2, justifyContent: 'center', opacity: disabled ? 0.6 : 1,
        },
        web,
      ]}
    >
      <RNText
        style={{
          position: 'absolute', top: 0, bottom: 0, lineHeight: H - 3, fontSize: 15, fontWeight: '800', letterSpacing: 1,
          left: value ? 16 : undefined, right: value ? undefined : 16,
          color: value ? '#FFF8E6' : '#CFC6B4',
          textShadowColor: value ? 'rgba(106,78,30,0.45)' : 'rgba(255,255,255,0.95)',
          textShadowOffset: { width: 0, height: value ? -1 : 1 }, textShadowRadius: 0,
        }}
      >
        {value ? 'ON' : 'OFF'}
      </RNText>
      <View
        style={[
          {
            position: 'absolute', top: (H - K) / 2 - 1.5, left: value ? W - K - PAD - 3 : PAD - 1.5,
            width: K, height: K, borderRadius: K / 2, backgroundColor: '#FFFFFF',
            borderWidth: 1, borderColor: '#E9E2D4',
            shadowColor: '#382D20', shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 4,
          },
          web,
        ]}
      />
    </Pressable>
  );
}