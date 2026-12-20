import { SERVER_URL as SHARED_SERVER_URL, API_BASE_URL as SHARED_API_BASE_URL } from '../lib/server';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, Image, Linking, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaView, ScrollView } from 'react-native';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import { Text } from '../lib/gold-ui';

/**
 * صفحة "التعريف بالمكتبة والكلية" للضيف والطالب. الملف نفسه (about.tsx) يحتوي المكوّن والصفحة التي تجلب البيانات.
 */

export const UNIVERSITY_URL = 'https://uoz.edu.ly';

export const PROFILE_DEPARTMENTS = [
  'قسم علم التقنية الحيوية', 'قسم علم النبات', 'قسم الكيمياء',
  'قسم علم الحاسوب', 'قسم علم البيئة', 'قسم الجيولوجيا',
  'قسم الرياضيات', 'قسم الأحياء الدقيقة', 'قسم الفيزياء',
  'قسم الإحصاء', 'قسم علم الحيوان',
];

const DEPT_ICON: Record<string, string> = {
  'قسم علم التقنية الحيوية': '🧬', 'قسم علم النبات': '🌿', 'قسم الكيمياء': '⚗️', 'قسم علم الحاسوب': '💻',
  'قسم علم البيئة': '🌍', 'قسم الجيولوجيا': '🪨', 'قسم الرياضيات': '📐', 'قسم الأحياء الدقيقة': '🔬',
  'قسم الفيزياء': '⚛️', 'قسم الإحصاء': '📊', 'قسم علم الحيوان': '🦎',
};

// إنجازات الجامعة والمكتبة: عدّل هذه القائمة بحرية. (للأرقام الرسمية المحدّثة راجع صفحة "الجامعة في أرقام" على موقع الجامعة.)
export const ACHIEVEMENTS: { icon: string; title: string; text: string }[] = [
  { icon: '🏛️', title: 'جامعة حكومية عريقة', text: 'جامعة الزنتان (جامعة الجبل الغربي سابقاً) إحدى الجامعات الحكومية الليبية، ومقرها مدينة الزنتان على قمم الجبل الغربي.' },
  { icon: '🌱', title: 'كلية العلوم: النواة الأولى', text: 'تأسست كلية العلوم عام 1991م بالقرار رقم 745، وكانت النواة الأولى لتأسيس الجامعة.' },
  { icon: '🎓', title: 'ثماني كليات', text: 'تضم الجامعة كليات الطب البشري، التقنية الطبية، طب الأسنان، التقنية، العلوم، الهندسة، التربية، والقانون والعلوم السياسية.' },
  { icon: '📰', title: 'دوريات علمية محكّمة', text: 'تصدر الجامعة دوريات علمية باللغتين العربية والإنجليزية، من بينها مجلة الجبل العلمية.' },
  { icon: '💡', title: 'المعرض العلمي السنوي', text: 'معرض سنوي لابتكارات ومشاريع الطلبة بحضور قيادات الجامعة والكلية والمجلس البلدي.' },
  { icon: '📚', title: 'المكتبة الرقمية', text: 'إطلاق نظام إلكتروني للمكتبة: كتب ومراجع ومشاريع تخرج وبطاقات عضوية رقمية بـ QR.' },
];

const GOLD = '#9C7638';
const GOLD_DARK = '#6F552F';
const GOLD_LIGHT = '#C4A258';
const BEIGE = '#FFFFFF';
const BEIGE_SOFT = '#FCF9F3';
const BORDER = '#D4B46A';
const TEXT = '#382D20';
const MUTED = '#6B5D49';
const ND = Platform.OS !== 'web';

function FadeUp({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: any }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 600, delay, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

function Orbs() {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = (v: Animated.Value, d: number) =>
      Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(v, { toValue: 0, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ])).start();
    loop(a, 6000); loop(b, 8500);
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={{ position: 'absolute', top: -80, right: -60, width: 280, height: 280, borderRadius: 140, backgroundColor: 'rgba(255,243,209,0.30)',
        transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, 36] }) }, { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, -22] }) }] }} />
      <Animated.View style={{ position: 'absolute', bottom: -90, left: -70, width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.14)',
        transform: [{ translateY: b.interpolate({ inputRange: [0, 1], outputRange: [0, -40] }) }, { translateX: b.interpolate({ inputRange: [0, 1], outputRange: [0, 26] }) }] }} />
    </View>
  );
}

/** زر ذهبي/بيج راقٍ: لمعة علوية + انكماش عند اللمس + مسحة ضوء */
function GoldButton({ label, onPress, variant = 'gold', small = false }: { label: string; onPress: () => void; variant?: 'gold' | 'beige'; small?: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(120);
  const gold = variant === 'gold';
  return (
    <Pressable
      onPressIn={() => Animated.spring(scale, { toValue: 0.95, friction: 6, tension: 220, useNativeDriver: ND }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: ND }).start()}
      onPress={() => {
        sweep.setValue(0);
        Animated.timing(sweep, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
        onPress();
      }}>
      <Animated.View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={[
          pb.btn, small && { paddingVertical: 7, paddingHorizontal: 14 },
          gold ? { backgroundColor: '#F1E5CC', borderColor: '#D6B76D' } : { backgroundColor: '#FFFFFF', borderColor: '#D4B46A' },
          { transform: [{ scale }] },
        ]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 14, overflow: 'hidden' }]}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '52%', backgroundColor: 'rgba(255,255,255,0.22)' }} />
          <Animated.View style={{
            position: 'absolute', top: -20, bottom: -20, width: Math.max(28, w * 0.28), backgroundColor: 'rgba(255,255,255,0.5)',
            opacity: sweep.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.4, w * 1.2] }) }, { rotate: '20deg' }],
          }} />
        </View>
        <Text style={[pb.txt, { color: gold ? '#6B4E1E' : GOLD_DARK }, small && { fontSize: 14 }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}
const pb = StyleSheet.create({
  btn: { paddingVertical: 11, paddingHorizontal: 20, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#8A6420', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  txt: { fontWeight: '900', fontSize: 15 },
});

const PLATFORM_SVG: Record<string, string> = {
  windows: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill='#0078D4' d='M2 3.6 10.5 2.4v8.1H2zM11.5 2.3 22 .8v9.7H11.5zM2 11.5h8.5v8.1L2 18.4zM11.5 11.5H22v11.7l-10.5-1.5z'/></svg>",
  android: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><g fill='#3DDC84'><path d='M4.5 9.5h15a7.5 7.5 0 0 0-15 0z'/><rect x='4.5' y='10.5' width='15' height='8' rx='2'/><rect x='1.5' y='10.5' width='2' height='6' rx='1'/><rect x='20.5' y='10.5' width='2' height='6' rx='1'/><rect x='8' y='17' width='2.6' height='4.5' rx='1.3'/><rect x='13.4' y='17' width='2.6' height='4.5' rx='1.3'/></g><path stroke='#3DDC84' stroke-width='1.2' stroke-linecap='round' d='M8 3.2 9.3 5.3M16 3.2 14.7 5.3'/><circle cx='9.3' cy='7.3' r='.9' fill='#fff'/><circle cx='14.7' cy='7.3' r='.9' fill='#fff'/></svg>",
  apple: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill='#1D1D1F' d='M18.71 19.5C17.88 20.74 17 21.95 15.66 21.97C14.32 22 13.89 21.18 12.37 21.18C10.84 21.18 10.37 21.95 9.1 22C7.79 22.05 6.8 20.68 5.96 19.47C4.25 17 2.94 12.45 4.7 9.39C5.57 7.87 7.13 6.91 8.82 6.88C10.1 6.86 11.32 7.75 12.11 7.75C12.89 7.75 14.37 6.68 15.92 6.84C16.57 6.87 18.39 7.1 19.56 8.82C19.47 8.88 17.39 10.1 17.41 12.63C17.44 15.65 20.06 16.66 20.09 16.67C20.06 16.74 19.67 18.11 18.71 19.5M13 3.5C13.73 2.67 14.94 2.04 15.94 2C16.07 3.17 15.6 4.35 14.9 5.19C14.21 6.04 13.07 6.7 11.95 6.61C11.8 5.46 12.36 4.26 13 3.5Z'/></svg>",
};
const PLATFORM_IMG: Record<string, any> = {
  windows: require('../../assets/images/w.jpeg'),
  android: require('../../assets/images/android.jpeg'),
  apple: require('../../assets/images/os.jpeg'),
};
function PlatformLogo({ name }: { name: string }) {
  if (PLATFORM_IMG[name]) return <Image source={PLATFORM_IMG[name]} style={{ width: 96, height: 72, alignSelf: 'center' }} resizeMode="contain" />;
  if (Platform.OS === 'web') {
    return <Image source={{ uri: 'data:image/svg+xml;utf8,' + encodeURIComponent(PLATFORM_SVG[name]) }} style={{ width: 44, height: 44 }} resizeMode="contain" />;
  }
  // على الجوال (Image لا يعرض SVG): شعار مرسوم بالمكوّنات
  if (name === 'windows') {
    return <View style={{ width: 40, height: 40, flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: 18.5, height: 18.5, backgroundColor: '#0078D4' }} />)}</View>;
  }
  if (name === 'android') {
    return (
      <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'flex-end' }}>
        <View style={{ width: 34, height: 17, borderTopLeftRadius: 17, borderTopRightRadius: 17, backgroundColor: '#3DDC84' }} />
        <View style={{ width: 34, height: 18, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: '#3DDC84', marginTop: 2 }} />
      </View>
    );
  }
  return <Text style={{ fontSize: 40, color: '#1D1D1F' }}>{'\uF8FF'}</Text>;
}

const fmtDate = (d: any) => {
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '';
  try { return dt.toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return dt.toDateString(); }
};

type Props = {
  categories?: any[]; logo?: any; profile?: any;
  resolveUrl?: (u: string) => string; onBack?: () => void; backLabel?: string;
};

function LibraryProfile({ categories = [], logo, profile = {}, resolveUrl = (u: string) => u, onBack, backLabel = 'رجوع ↩' }: Props) {
  categories = Array.isArray(categories) ? categories : [];
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  // عدد أعمدة ثابت لتظهر الكتب جنباً إلى جنب (لا فوق بعضها)
  const cols = width >= 1000 ? 4 : width >= 700 ? 3 : 2;
  const tileW: any = `${(100 / cols) - 2}%`;
  const [activityImg, setActivityImg] = useState<string | null>(null);

  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center', gap: 18 }}>
      {/* ===== الواجهة الرئيسية ===== */}
      <FadeUp>
        <View style={st.hero}>
          <Orbs />
          <View style={st.heroTop}>
            {onBack ? <GoldButton small variant="beige" label={backLabel} onPress={onBack} /> : <View />}
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 9 }}>
              <View style={{ alignItems: 'center', gap: 3 }}>
                <Image source={require('../../assets/images/333.jpg')} style={st.logo} resizeMode="contain" />
                <Text style={st.logoCaption}>الجامعة</Text>
              </View>
              <View style={{ alignItems: 'center', gap: 3 }}>
                <Image source={require('../../assets/images/444.jpg')} style={st.logo} resizeMode="contain" />
                <Text style={st.logoCaption}>الكلية</Text>
              </View>
              {logo ? <View style={{ alignItems: 'center', gap: 3 }}><Image source={logo} style={st.logo} resizeMode="contain" /><Text style={st.logoCaption}>المكتبة</Text></View> : null}
            </View>
          </View>
          <Text style={st.heroKicker}>UNIVERSITY OF ZINTAN LIBRARY</Text>
          <Text style={st.heroTitle}>{profile.library_title || 'منظومة إدارة المكتبة'}</Text>
          <Text style={st.heroSub}>{profile.hero_subtitle || 'ليبيا · الجبل الغربي — معرفة مفتوحة لكل كليات الجامعة وأقسامها'}</Text>
          <View style={st.heroBtns}>
            <GoldButton variant="beige" label="🌐 زيارة موقع الجامعة" onPress={() => open(profile.website_url || UNIVERSITY_URL)} />
          </View>
         
          <View style={st.stats}>
            {[
              { n: categories.length, l: 'قسماً في قاعدة البيانات' },
              { n: '3', l: 'أنظمة تشغيل مدعومة' }, { n: '24/7', l: 'إمكانية الوصول للنظام' },
            ].map((s, i) => (
              <View key={i} style={st.stat}><Text style={st.statN}>{s.n}</Text><Text style={st.statL}>{s.l}</Text></View>
            ))}
          </View>
        </View>
      </FadeUp>

      {/* ===== نبذة عن الجامعة والمكتبة ===== */}
      <FadeUp delay={120}>
        <View style={[st.card, wide && { flexDirection: 'row-reverse', gap: 18 }]}>
          <View style={{ flex: 1 }}>
            <Text style={st.h2}>🏛️ نبذة عن جامعة الزنتان</Text>
            <Text style={st.p}>
              {profile.university_about || 'جامعة الزنتان إحدى الجامعات الحكومية في ليبيا، وتضم كليات طبية وعلمية وإنسانية.'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={st.h2}>📖 نبذة عن المكتبة</Text>
            <Text style={st.p}>
              {profile.library_about || 'توفر المكتبة الكتب والمراجع الرقمية ومشاريع التخرج والأنشطة والفعاليات وبطاقات العضوية الرقمية.'}
            </Text>
            {profile.mission ? <Text style={st.p}>🎯 الرسالة: {profile.mission}</Text> : null}
            {profile.vision ? <Text style={st.p}>✨ الرؤية: {profile.vision}</Text> : null}
            <View style={{ flexDirection: 'row-reverse', marginTop: 6 }}>
              <GoldButton small label="موقع الجامعة الرسمي ↗" onPress={() => open(profile.website_url || UNIVERSITY_URL)} />
            </View>
          </View>
        </View>
      </FadeUp>

      <View style={st.card}>
        <Text style={st.h2}>📱 يعمل على جميع الأنظمة</Text>
        <Text style={st.p}>تتكيف الواجهة مع أحجام الشاشات المختلفة، ويمكن الوصول إلى المكتبة عبر متصفح الويب أو تطبيق Android وiOS.</Text>
        <View style={st.platformRow}>
          {[
            { key: 'windows', title: 'Windows', text: 'أجهزة الكمبيوتر · متصفحات الويب الحديثة' },
            { key: 'android', title: 'Android', text: 'الهواتف والأجهزة اللوحية' },
            { key: 'apple', title: 'iOS', text: 'iPhone وiPad · تطبيق iOS' },
          ].map((item) => (
            <View key={item.key} style={[st.platformCard, !wide && { width: '100%' }]}>
              <PlatformLogo name={item.key} />
              <Text style={[st.achTitle, { textAlign: 'center', alignSelf: 'center' }]}>{item.title}</Text>
              <Text style={[st.achText, { textAlign: 'center', alignSelf: 'center' }]}>{item.text}</Text>
            </View>
          ))}
        </View>
      </View>
      {/* ===== الإنجازات ===== */}
      <View style={st.card}>
        <Text style={st.h2}>🏆 إنجازات الجامعة والمكتبة</Text>
        <View style={st.grid}>
          {ACHIEVEMENTS.map((a, i) => (
            <FadeUp key={i} delay={i * 90} style={[st.achCard, wide ? { width: '32%' } : { width: '100%' }]}>
              <View style={st.achIcon}><Text style={{ fontSize: 26 }}>{a.icon}</Text></View>
              <Text style={st.achTitle}>{a.title}</Text>
              <Text style={st.achText}>{a.text}</Text>
            </FadeUp>
          ))}
        </View>
        <View style={{ flexDirection: 'row-reverse', marginTop: 12 }}>
          <GoldButton small variant="beige" label="الجامعة في أرقام ↗" onPress={() => open(profile.website_url || UNIVERSITY_URL)} />
        </View>
      </View>

      {/* ===== أقسام المكتبة (بصور الأقسام الموجودة في النظام) ===== */}
      {true ? (
        <View style={st.card}>
          <Text style={st.h2}>🗂️ الأقسام المسجلة في قاعدة البيانات ({categories.length})</Text>
          {categories.length === 0 ? <Text style={st.p}>لا توجد أقسام مسجلة حالياً في قاعدة البيانات.</Text> : null}
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' }}>
            {categories.map((c: any) => (
              <View key={c.id} style={[st.catTile, { width: tileW }]}>
                {c.image_url
                  ? <Image source={{ uri: resolveUrl(c.image_url) }} style={st.catTileImg} resizeMode="cover" />
                  : <View style={[st.catTileImg, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontSize: 34 }}>📚</Text></View>}
                <Text numberOfLines={2} style={st.catTileName}>{c.Name}</Text>
                <Text style={st.catTileCount}>قسم معتمد في النظام</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* ===== تذييل ===== */}
      <View style={[st.card, { alignItems: 'center' }]}>
        <Text style={st.h2}>🌐 تعرّف أكثر على الجامعة</Text>
        <Text style={[st.p, { textAlign: 'center' }]}>الأخبار والكليات والدوريات العلمية والجامعة في أرقام على الموقع الرسمي.</Text>
        <GoldButton label={`${UNIVERSITY_URL.replace('https://', '')} ↗`} onPress={() => open(profile.website_url || UNIVERSITY_URL)} />
      </View>

      <Modal visible={!!activityImg} transparent animationType="fade" onRequestClose={() => setActivityImg(null)}>
        <Pressable style={st.lbOverlay} onPress={() => setActivityImg(null)}>
          <View style={st.lbBox}>
            {activityImg ? <Image source={{ uri: activityImg }} style={st.lbImg} resizeMode="contain" /> : null}
            <View style={{ marginTop: 12 }}><GoldButton small label="إغلاق ✕" onPress={() => setActivityImg(null)} /></View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { backgroundColor: '#F6EFE2', borderRadius: 28, padding: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#D4B46A',
    shadowColor: '#8A6420', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo: { width: 58, height: 58, borderRadius: 29, borderWidth: 1.5, borderColor: '#D6B76D', backgroundColor: '#FFFFFF' },
  logoCaption: { color: '#6B4E1E', fontSize: 11, fontWeight: '800' },
  heroKicker: { color: '#8A6A33', fontSize: 15, fontWeight: '800', letterSpacing: 2, textAlign: 'right', marginTop: 12 },
  heroTitle: { color: '#382D20', fontSize: 32, fontWeight: '900', textAlign: 'right', marginTop: 4 },
  heroSub: { color: '#6B5D49', fontSize: 17, textAlign: 'right', marginTop: 6, lineHeight: 20 },
  heroBtns: { flexDirection: 'row-reverse', gap: 10, marginTop: 16, flexWrap: 'wrap' },
  stats: { flexDirection: 'row-reverse', gap: 10, marginTop: 18, flexWrap: 'wrap' },
  stat: { flexGrow: 1, flexBasis: 110, backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#D4B46A' },
  statN: { color: '#6B4E1E', fontSize: 26, fontWeight: '900' },
  statL: { color: '#6B5D49', fontSize: 15, fontWeight: 'bold', marginTop: 2 },

  card: { backgroundColor: '#FCF9F3', borderRadius: 24, padding: 20, borderWidth: 1.25, borderColor: BORDER, shadowColor: '#8A6420', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  h2: { fontSize: 21, fontWeight: '900', color: GOLD_DARK, textAlign: 'right', marginBottom: 12 },
  p: { fontSize: 17, color: TEXT, lineHeight: 23, textAlign: 'right', marginBottom: 8 },
  b: { fontWeight: '900', color: GOLD_DARK },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  platformRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  platformCard: { width: '32%', minWidth: 190, flexGrow: 1, backgroundColor: BEIGE_SOFT, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BORDER, alignItems: 'flex-end' },

  achCard: { backgroundColor: BEIGE_SOFT, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BORDER, alignItems: 'flex-end' },
  achIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#F1E5CC', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  achTitle: { fontSize: 18, fontWeight: '900', color: GOLD_DARK, textAlign: 'right' },
  achText: { fontSize: 16, color: TEXT, lineHeight: 20, textAlign: 'right', marginTop: 4 },

  deptCard: { backgroundColor: BEIGE_SOFT, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: BORDER, alignItems: 'center', gap: 6 },
  deptCardActive: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A', shadowColor: '#8A6420', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  deptLogo: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#F1E5CC', borderWidth: 1.5, borderColor: '#D6B76D', alignItems: 'center', justifyContent: 'center' },
  deptName2: { fontSize: 19, fontWeight: '900', color: GOLD_DARK, textAlign: 'right' },
  deptName: { fontSize: 16, fontWeight: '900', color: GOLD_DARK, textAlign: 'center' },
  deptMeta: { fontSize: 14, color: MUTED, fontWeight: 'bold' },

  actCard: { backgroundColor: BEIGE_SOFT, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: BORDER },
  actImgWrap: { width: '100%', height: 190 },
  actImg: { width: '100%', height: '100%' },
  actTitle: { fontSize: 19, fontWeight: '900', color: GOLD_DARK, textAlign: 'right', marginVertical: 6 },
  badgeRow: { flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' },
  dateBadge: { backgroundColor: BEIGE, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1, borderColor: BORDER },
  dateTxt: { fontSize: 14, fontWeight: 'bold', color: GOLD_DARK },
  empty: { alignItems: 'center', padding: 24, gap: 8 },
  emptyTxt: { color: MUTED, fontWeight: 'bold', fontSize: 17 },

  gCard: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: BORDER },
  gImg: { width: '100%', height: 190, backgroundColor: BEIGE },
  gCat: { fontSize: 14, fontWeight: 'bold', color: GOLD, textAlign: 'right' },
  gTitle: { fontSize: 17, fontWeight: '900', color: GOLD_DARK, textAlign: 'right', marginTop: 2 },

  catTile: { backgroundColor: BEIGE_SOFT, borderRadius: 16, padding: 8, borderWidth: 1, borderColor: '#D4B46A', alignItems: 'center' },
  catTileImg: { width: '100%', height: 110, borderRadius: 12, backgroundColor: '#EBE1CF' },
  catTileName: { fontSize: 16, fontWeight: '900', color: GOLD_DARK, textAlign: 'center', marginTop: 6, minHeight: 40 },
  catTileCount: { fontSize: 13, color: MUTED, fontWeight: 'bold' },

  lbOverlay: { flex: 1, backgroundColor: 'rgba(40,28,15,0.8)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  lbBox: { width: '100%', maxWidth: 900, backgroundColor: '#fff', borderRadius: 22, padding: 16, alignItems: 'center' },
  lbImg: { width: '100%', height: 480 },
});

// ============ الصفحة: تجلب البيانات بنفسها ثم تعرض المكوّن ============
const SERVER_URL = SHARED_SERVER_URL;
const API = SHARED_API_BASE_URL;

const resolveServerUrl = (url: string) => {
  if (!url) return '';
  const value = String(url).trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(value)) return value;
  const filePath = value.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');
  return filePath ? `${SERVER_URL}/uploads/${filePath}` : '';
};

export default function AboutScreen() {
  const router = useRouter();
  const [categories, setCategories] = useState<any[]>([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [libraryProfile, setLibraryProfile] = useState<any>({});

  const loadGuestData = useCallback(async () => {
    // صفحة الضيف تعريفية فقط: لا تطلب قوائم الكتب أو المشاريع حتى لا تفشل
    // الصفحة بسبب مسارات لا تحتاجها الواجهة العامة.
    const [profileResult, categoriesResult] = await Promise.allSettled([
      fetch(`${API}/public/library-profile`),
      fetch(`${API}/categories`),
    ]);

    if (profileResult.status === 'fulfilled' && profileResult.value.ok) {
      try { setLibraryProfile(await profileResult.value.json()); } catch { setLibraryProfile({}); }
    }

    if (categoriesResult.status === 'fulfilled' && categoriesResult.value.ok) {
      try {
        const data = await categoriesResult.value.json();
        setCategories(Array.isArray(data) ? data : []);
        setCategoriesError('');
      } catch {
        setCategories([]);
        setCategoriesError('تعذر قراءة الأقسام من قاعدة البيانات.');
      }
    } else {
      setCategories([]);
      setCategoriesError('تعذر تحميل الأقسام من قاعدة البيانات؛ تحقق من تشغيل الخادم.');
    }
  }, []);

  useFocusEffect(useCallback(() => { loadGuestData(); }, [loadGuestData]));
  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BEIGE }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: Platform.OS === 'web' ? 24 : 14, paddingBottom: 40 }}>
        <LibraryProfile categories={categories} logo={require('../../assets/images/مكتبة .png')} profile={libraryProfile} resolveUrl={resolveServerUrl} onBack={goBack} />
        {categoriesError ? <Text style={{ color: MUTED, textAlign: 'center', marginTop: 12, fontSize: 13 }}>{categoriesError}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}