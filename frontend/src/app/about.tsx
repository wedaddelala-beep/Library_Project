import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, Image, Linking, Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaView, ScrollView } from 'react-native';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';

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

const GOLD = '#B8893A';
const GOLD_DARK = '#8A6A2A';
const GOLD_LIGHT = '#D4AF37';
const BEIGE = '#FBF4E2';
const BEIGE_SOFT = '#FFF9EA';
const BORDER = '#E8D5A6';
const TEXT = '#5A4824';
const MUTED = '#9A8860';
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
          gold ? { backgroundColor: GOLD, borderColor: 'rgba(255,248,225,0.7)' } : { backgroundColor: '#FFF3D1', borderColor: GOLD },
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
        <Text style={[pb.txt, { color: gold ? '#FFFFFF' : GOLD_DARK }, small && { fontSize: 14 }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}
const pb = StyleSheet.create({
  btn: { paddingVertical: 11, paddingHorizontal: 20, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#8A6420', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  txt: { fontWeight: '900', fontSize: 15 },
});

const fmtDate = (d: any) => {
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '';
  try { return dt.toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return dt.toDateString(); }
};

type Img = { id: string; title: string; category: string; source: any };
type Props = {
  activities?: any[]; books?: any[]; projects?: any[]; images?: Img[]; logo?: any; profile?: any;
  resolveUrl?: (u: string) => string; onBack?: () => void; backLabel?: string;
};

function LibraryProfile({ activities = [], books = [], projects = [], images = [], logo, profile = {}, resolveUrl = (u: string) => u, onBack, backLabel = 'رجوع ↩' }: Props) {
  activities = Array.isArray(activities) ? activities : [];
  books = Array.isArray(books) ? books : [];
  projects = Array.isArray(projects) ? projects : [];
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const [dept, setDept] = useState<string>('all');
  const [lightbox, setLightbox] = useState<Img | null>(null);
  const [activityImg, setActivityImg] = useState<string | null>(null);

  const countBy = (list: any[], d: string) => list.filter((x) => x.Department === d).length;
  const shownActs = useMemo(
    () => activities.filter((a) => dept === 'all' || a.Department === dept),
    [activities, dept],
  );

  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center', gap: 18 }}>
      {/* ===== الواجهة الرئيسية ===== */}
      <FadeUp>
        <View style={st.hero}>
          <Orbs />
          <View style={st.heroTop}>
            {onBack ? <GoldButton small variant="beige" label={backLabel} onPress={onBack} /> : <View />}
            {logo ? <Image source={logo} style={st.logo} /> : null}
          </View>
          <Text style={st.heroKicker}>UNIVERSITY OF ZINTAN LIBRARY</Text>
          <Text style={st.heroTitle}>{profile.library_title || 'مكتبة جامعة الزنتان'}</Text>
          <Text style={st.heroSub}>{profile.hero_subtitle || 'ليبيا · الجبل الغربي — معرفة مفتوحة لكل كليات الجامعة وأقسامها'}</Text>
          <View style={st.heroBtns}>
            <GoldButton variant="beige" label="🌐 زيارة موقع الجامعة" onPress={() => open(profile.website_url || UNIVERSITY_URL)} />
          </View>
          <View style={st.stats}>
            {[
              { n: PROFILE_DEPARTMENTS.length, l: 'قسماً علمياً' }, { n: books.length, l: 'كتاباً ومرجعاً' },
              { n: projects.length, l: 'مشروع تخرج' }, { n: activities.length, l: 'نشاطاً وفعالية' },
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

      {/* ===== الأقسام + نشاط كل قسم ===== */}
      <View style={st.card}>
        <Text style={st.h2}>🔬 الأقسام العلمية وأنشطتها</Text>
        <View style={st.grid}>
          {PROFILE_DEPARTMENTS.map((d, i) => {
            const active = dept === d;
            return (
              <FadeUp key={d} delay={i * 50} style={wide ? { width: '24%' } : { width: '48%' }}>
                <Pressable onPress={() => setDept(active ? 'all' : d)} style={[st.deptCard, active && st.deptCardActive]}>
                  <Text style={{ fontSize: 28 }}>{DEPT_ICON[d] || '🔬'}</Text>
                  <Text style={[st.deptName, active && { color: '#fff' }]} numberOfLines={2}>{d}</Text>
                  <Text style={[st.deptMeta, active && { color: '#FFF3D1' }]}>
                    📚 {countBy(books, d)} · 🎓 {countBy(projects, d)} · 🏛️ {countBy(activities, d)}
                  </Text>
                </Pressable>
              </FadeUp>
            );
          })}
        </View>
        {dept !== 'all' && (
          <View style={{ flexDirection: 'row-reverse', marginTop: 12 }}>
            <GoldButton small variant="beige" label="عرض أنشطة كل الأقسام ✕" onPress={() => setDept('all')} />
          </View>
        )}
      </View>

      {/* ===== الكتب والمراجع المتاحة للضيف ===== */}
      <View style={st.card}>
        <Text style={st.h2}>📚 الكتب والمراجع المتاحة ({books.length})</Text>
        {books.length === 0 ? (
          <View style={st.empty}><Text style={{ fontSize: 32 }}>📖</Text><Text style={st.emptyTxt}>لا توجد كتب منشورة للعرض حالياً</Text></View>
        ) : (
          <View style={{ gap: 10 }}>
            {books.slice(0, 30).map((b: any, i: number) => (
              <View key={b.id ?? i} style={{ flexDirection: 'row-reverse', gap: 12, alignItems: 'center', padding: 10, borderRadius: 16, backgroundColor: BEIGE_SOFT, borderWidth: 1, borderColor: BORDER }}>
                {b.image_url ? <Image source={{ uri: resolveUrl(b.image_url) }} style={{ width: 76, height: 96, borderRadius: 10, backgroundColor: BEIGE }} resizeMode="cover" /> : <View style={{ width: 76, height: 96, borderRadius: 10, backgroundColor: BEIGE, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 30 }}>📘</Text></View>}
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={{ color: GOLD_DARK, fontWeight: '900', fontSize: 15, textAlign: 'right' }}>{b.Title || 'كتاب بدون عنوان'}</Text>
                  <Text style={{ color: MUTED, fontSize: 13, textAlign: 'right', marginTop: 4 }}>{b.Author || 'المؤلف غير محدد'}</Text>
                  <Text style={{ color: MUTED, fontSize: 12, textAlign: 'right', marginTop: 3 }}>{b.Department || 'قسم عام'} · تاريخ الإصدار: {b.PublicationDate || b.PublicationYear || 'غير محدد'}</Text>
                </View>
              </View>
            ))}
            {books.length > 30 ? <Text style={{ color: MUTED, textAlign: 'center', fontWeight: '700' }}>يُعرض أول 30 كتاباً في واجهة الضيف</Text> : null}
          </View>
        )}
      </View>

      {/* ===== مشاريع التخرج للضيف ===== */}
      <View style={st.card}>
        <Text style={st.h2}>🎓 مشاريع التخرج ({projects.length})</Text>
        {projects.length === 0 ? <View style={st.empty}><Text style={{ fontSize: 30 }}>🎓</Text><Text style={st.emptyTxt}>لا توجد مشاريع منشورة حالياً</Text></View> : projects.slice(0, 20).map((p: any, i: number) => (
          <View key={p.id ?? i} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12, padding: 10, marginBottom: 8, borderRadius: 14, backgroundColor: BEIGE_SOFT, borderWidth: 1, borderColor: BORDER }}>
            {p.image_url ? <Image source={{ uri: resolveUrl(p.image_url) }} style={{ width: 66, height: 82, borderRadius: 9 }} resizeMode="cover" /> : <Text style={{ fontSize: 30 }}>🎓</Text>}
            <View style={{ flex: 1 }}><Text style={{ color: GOLD_DARK, fontWeight: '900', textAlign: 'right' }}>{p.Title}</Text><Text style={{ color: MUTED, textAlign: 'right', marginTop: 4 }}>{p.Department || ''} {p.Year || ''}</Text></View>
          </View>
        ))}
      </View>

      {/* ===== الأنشطة ===== */}
      <View style={st.card}>
        <Text style={st.h2}>🎯 {dept === 'all' ? 'أنشطة وفعاليات المكتبة' : `أنشطة ${dept}`} ({shownActs.length})</Text>
        {shownActs.length === 0 ? (
          <View style={st.empty}><Text style={{ fontSize: 36 }}>🗓️</Text><Text style={st.emptyTxt}>لا توجد أنشطة منشورة هنا بعد</Text></View>
        ) : (
          <View style={{ gap: 12 }}>
            {shownActs.map((a, i) => (
              <FadeUp key={a.id ?? i} delay={Math.min(i, 6) * 70}>
                <View style={[st.actCard, wide && { flexDirection: 'row-reverse' }]}>
                  {a.image_url ? (
                    <Pressable onPress={() => setActivityImg(resolveUrl(a.image_url))} style={[st.actImgWrap, wide && { width: 240 }]}>
                      <Image source={{ uri: resolveUrl(a.image_url) }} style={st.actImg} resizeMode="cover" />
                    </Pressable>
                  ) : null}
                  <View style={{ flex: 1, padding: 14 }}>
                    <View style={st.badgeRow}>
                      <View style={st.dateBadge}><Text style={st.dateTxt}>📅 {fmtDate(a.ActivityDate)}</Text></View>
                      <View style={[st.dateBadge, { backgroundColor: '#FFF3D1' }]}><Text style={st.dateTxt}>{a.Department || 'نشاط عام'}</Text></View>
                    </View>
                    <Text style={st.actTitle}>{a.Title}</Text>
                    {a.Description ? <Text style={st.p}>{a.Description}</Text> : null}
                  </View>
                </View>
              </FadeUp>
            ))}
          </View>
        )}
      </View>

      {/* ===== المعرض ===== */}
      {images.length > 0 && (
        <View style={st.card}>
          <Text style={st.h2}>🖼️ معرض المكتبة والفعاليات</Text>
          <View style={st.grid}>
            {images.map((img, i) => (
              <FadeUp key={img.id} delay={i * 70} style={wide ? { width: '32%' } : { width: '100%' }}>
                <Pressable onPress={() => setLightbox(img)} style={st.gCard}>
                  <Image source={img.source} style={st.gImg} resizeMode="cover" />
                  <View style={{ padding: 10 }}>
                    <Text style={st.gCat}>{img.category}</Text>
                    <Text style={st.gTitle} numberOfLines={2}>{img.title}</Text>
                  </View>
                </Pressable>
              </FadeUp>
            ))}
          </View>
        </View>
      )}

      {/* ===== تذييل ===== */}
      <View style={[st.card, { alignItems: 'center' }]}>
        <Text style={st.h2}>🌐 تعرّف أكثر على الجامعة</Text>
        <Text style={[st.p, { textAlign: 'center' }]}>الأخبار والكليات والدوريات العلمية والجامعة في أرقام على الموقع الرسمي.</Text>
        <GoldButton label={`${UNIVERSITY_URL.replace('https://', '')} ↗`} onPress={() => open(profile.website_url || UNIVERSITY_URL)} />
      </View>

      <Modal visible={!!lightbox || !!activityImg} transparent animationType="fade" onRequestClose={() => { setLightbox(null); setActivityImg(null); }}>
        <Pressable style={st.lbOverlay} onPress={() => { setLightbox(null); setActivityImg(null); }}>
          <View style={st.lbBox}>
            {lightbox ? <Image source={lightbox.source} style={st.lbImg} resizeMode="contain" /> : null}
            {activityImg ? <Image source={{ uri: activityImg }} style={st.lbImg} resizeMode="contain" /> : null}
            {lightbox ? <Text style={st.gTitle}>{lightbox.title}</Text> : null}
            <View style={{ marginTop: 12 }}><GoldButton small label="إغلاق ✕" onPress={() => { setLightbox(null); setActivityImg(null); }} /></View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { backgroundColor: GOLD, borderRadius: 28, padding: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,248,225,0.6)',
    shadowColor: '#8A6420', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#FFF3D1' },
  heroKicker: { color: '#FFF3D1', fontSize: 13, fontWeight: '800', letterSpacing: 2, textAlign: 'right', marginTop: 12 },
  heroTitle: { color: '#fff', fontSize: 32, fontWeight: '900', textAlign: 'right', marginTop: 4 },
  heroSub: { color: '#FFF0C4', fontSize: 15, textAlign: 'right', marginTop: 6, lineHeight: 20 },
  heroBtns: { flexDirection: 'row-reverse', gap: 10, marginTop: 16, flexWrap: 'wrap' },
  stats: { flexDirection: 'row-reverse', gap: 10, marginTop: 18, flexWrap: 'wrap' },
  stat: { flexGrow: 1, flexBasis: 110, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 16, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  statN: { color: '#fff', fontSize: 26, fontWeight: '900' },
  statL: { color: '#FFF3D1', fontSize: 13, fontWeight: 'bold', marginTop: 2 },

  card: { backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: BORDER },
  h2: { fontSize: 19, fontWeight: '900', color: GOLD_DARK, textAlign: 'right', marginBottom: 12 },
  p: { fontSize: 15, color: TEXT, lineHeight: 23, textAlign: 'right', marginBottom: 8 },
  b: { fontWeight: '900', color: GOLD_DARK },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },

  achCard: { backgroundColor: BEIGE_SOFT, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: BORDER, alignItems: 'flex-end' },
  achIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFF3D1', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  achTitle: { fontSize: 16, fontWeight: '900', color: GOLD_DARK, textAlign: 'right' },
  achText: { fontSize: 14, color: TEXT, lineHeight: 20, textAlign: 'right', marginTop: 4 },

  deptCard: { backgroundColor: BEIGE_SOFT, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: BORDER, alignItems: 'center', gap: 6 },
  deptCardActive: { backgroundColor: GOLD, borderColor: GOLD_LIGHT, shadowColor: '#8A6420', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  deptName: { fontSize: 14, fontWeight: '900', color: GOLD_DARK, textAlign: 'center' },
  deptMeta: { fontSize: 12, color: MUTED, fontWeight: 'bold' },

  actCard: { backgroundColor: BEIGE_SOFT, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: BORDER },
  actImgWrap: { width: '100%', height: 190 },
  actImg: { width: '100%', height: '100%' },
  actTitle: { fontSize: 17, fontWeight: '900', color: GOLD_DARK, textAlign: 'right', marginVertical: 6 },
  badgeRow: { flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' },
  dateBadge: { backgroundColor: BEIGE, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1, borderColor: BORDER },
  dateTxt: { fontSize: 12, fontWeight: 'bold', color: GOLD_DARK },
  empty: { alignItems: 'center', padding: 24, gap: 8 },
  emptyTxt: { color: MUTED, fontWeight: 'bold', fontSize: 15 },

  gCard: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: BORDER },
  gImg: { width: '100%', height: 190, backgroundColor: BEIGE },
  gCat: { fontSize: 12, fontWeight: 'bold', color: GOLD, textAlign: 'right' },
  gTitle: { fontSize: 15, fontWeight: '900', color: GOLD_DARK, textAlign: 'right', marginTop: 2 },

  lbOverlay: { flex: 1, backgroundColor: 'rgba(40,28,15,0.8)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  lbBox: { width: '100%', maxWidth: 900, backgroundColor: '#fff', borderRadius: 22, padding: 16, alignItems: 'center' },
  lbImg: { width: '100%', height: 480 },
});

// ============ الصفحة: تجلب البيانات بنفسها ثم تعرض المكوّن ============
const getServerHost = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname || '127.0.0.1';
  const c = Constants as any;
  const hostValue = c.expoConfig?.hostUri || c.expoConfig?.debuggerHost || c.manifest?.debuggerHost || c.manifest2?.extra?.expoClient?.hostUri || '';
  return String(hostValue).split(':')[0] || '127.0.0.1';
};
const HOST = getServerHost();
const SERVER_URL = `http://${HOST}:5000`;
const API = `${SERVER_URL}/api`;

const resolveServerUrl = (url: string) => {
  if (!url) return '';
  const value = String(url).trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(value)) return value;
  const filePath = value.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');
  return filePath ? `${SERVER_URL}/uploads/${filePath}` : '';
};

export default function AboutScreen() {
  const router = useRouter();
  const [activities, setActivities] = useState<any[]>([]);
  const [books, setBooks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [libraryProfile, setLibraryProfile] = useState<any>({});

  const loadGuestData = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const [a, b, p, lp] = await Promise.all([
        fetch(`${API}/activities`), fetch(`${API}/books`), fetch(`${API}/projects`), fetch(`${API}/public/library-profile`),
      ]);
      if (!a.ok || !b.ok || !p.ok) throw new Error('تعذر تحميل بيانات المكتبة من الخادم.');
      const [aj, bj, pj] = await Promise.all([a.json(), b.json(), p.json()]);
      if (lp.ok) setLibraryProfile(await lp.json());
      setActivities(Array.isArray(aj) ? aj : []);
      setBooks(Array.isArray(bj) ? bj : []);
      setProjects(Array.isArray(pj) ? pj : []);
    } catch (e: any) { setLoadError(e?.message || 'تعذر الاتصال بالخادم.'); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { loadGuestData(); }, [loadGuestData]));
  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BEIGE }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: Platform.OS === 'web' ? 24 : 14, paddingBottom: 40 }}>
        {loadError ? (
          <View style={{ backgroundColor: '#FFF3D1', borderColor: BORDER, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14, alignItems: 'center', gap: 8 }}>
            <Text style={{ color: TEXT, textAlign: 'center', fontWeight: '700' }}>{loadError} تأكد من تشغيل خادم Python واتصال الجهاز بنفس الشبكة.</Text>
            <GoldButton small label={loading ? 'جاري إعادة المحاولة...' : 'إعادة تحميل بيانات المكتبة'} onPress={loadGuestData} />
          </View>
        ) : null}
        <LibraryProfile activities={activities} books={books} projects={projects} profile={libraryProfile} resolveUrl={resolveServerUrl} onBack={goBack} />
      </ScrollView>
    </SafeAreaView>
  );
}
