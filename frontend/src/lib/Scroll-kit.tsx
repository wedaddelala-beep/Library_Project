import React, { useRef, useState } from 'react';
import { ScrollView, View, Text, Pressable, Platform } from 'react-native';

const GOLD = '#B8893A';
const GOLD_DARK = '#9C7638';
const GOLD_LIGHT = '#D6B76D';
const BEIGE = '#F6EFE2';
const isWeb = Platform.OS === 'web';

const arrowBtn: any = {
  position: 'absolute', width: 34, height: 34, borderRadius: 17, backgroundColor: '#FCF9F3',
  borderWidth: 1.5, borderColor: GOLD_LIGHT, alignItems: 'center', justifyContent: 'center', zIndex: 20,
  shadowColor: '#382D20', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4,
};
const arrowTxt: any = { color: GOLD_DARK, fontSize: 22, fontWeight: '900', lineHeight: 26, textAlign: 'center' };

/**
 * شريط تمرير أفقي (للأقسام والفلاتر).
 * - لا يستخدم row-reverse (هو سبب عدم إمكانية التمرير يميناً ويساراً)،
 *   بل يعكس ترتيب العناصر في العربية ويبدأ من اليمين.
 * - شريط تمرير ظاهر + سهمان ‹ › على الويب.
 */
export function HScroll({ children, rtl = true, style, contentContainerStyle, ...rest }: any) {
  const ref = useRef<any>(null);
  const x = useRef(0);
  const sizes = useRef({ view: 0, content: 0 });
  const inited = useRef(false);
  const [can, setCan] = useState({ left: false, right: false });

  const refresh = () => {
    const { view, content } = sizes.current;
    const l = x.current > 4;
    const r = x.current + view < content - 4;
    setCan((p) => (p.left === l && p.right === r ? p : { left: l, right: r }));
  };
  const initialScroll = () => {
    const { view, content } = sizes.current;
    if (rtl && !inited.current && view > 0 && content > view) {
      inited.current = true;
      ref.current?.scrollToEnd({ animated: false });
      x.current = content - view;
    }
    refresh();
  };
  const by = (d: number) => {
    const { view, content } = sizes.current;
    ref.current?.scrollTo({ x: Math.max(0, Math.min(content - view, x.current + d)), animated: true });
  };
  const items = rtl ? React.Children.toArray(children).reverse() : children;

  return (
    <View style={[{ position: 'relative' }, style]}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator
        scrollEventThrottle={16}
        onScroll={(e: any) => { x.current = e.nativeEvent.contentOffset.x; refresh(); }}
        onLayout={(e: any) => { sizes.current.view = e.nativeEvent.layout.width; initialScroll(); }}
        onContentSizeChange={(w: number) => { sizes.current.content = w; initialScroll(); }}
        contentContainerStyle={[{ alignItems: 'center', paddingBottom: isWeb ? 10 : 2 }, contentContainerStyle, { flexDirection: 'row' }]}
        {...rest}
      >
        {items}
      </ScrollView>
      {isWeb && can.left ? <Pressable onPress={() => by(-260)} style={[arrowBtn, { left: 2, top: 4 }]}><Text style={arrowTxt}>‹</Text></Pressable> : null}
      {isWeb && can.right ? <Pressable onPress={() => by(260)} style={[arrowBtn, { right: 2, top: 4 }]}><Text style={arrowTxt}>›</Text></Pressable> : null}
    </View>
  );
}

/**
 * تمرير عمودي رئيسي: شريط تمرير ظاهر + زرّا ▲ ▼ عائمان للصعود والنزول.
 */
export function VScroll({ children, style, contentContainerStyle, onScroll, ...rest }: any) {
  const ref = useRef<any>(null);
  const y = useRef(0);
  const sizes = useRef({ view: 0, content: 0 });
  const [st, setSt] = useState({ up: false, down: false });

  const refresh = () => {
    const { view, content } = sizes.current;
    const up = y.current > 80;
    const down = y.current + view < content - 80;
    setSt((p) => (p.up === up && p.down === down ? p : { up, down }));
  };
  const by = (d: number) => {
    const { view, content } = sizes.current;
    ref.current?.scrollTo({ y: Math.max(0, Math.min(content - view, y.current + d)), animated: true });
  };

  return (
    <View style={[{ flex: 1, minHeight: 0 }, style]}>
      <ScrollView
        ref={ref}
        style={{ flex: 1, minHeight: 0 }}
        showsVerticalScrollIndicator
        scrollEventThrottle={16}
        onScroll={(e: any) => { y.current = e.nativeEvent.contentOffset.y; refresh(); onScroll && onScroll(e); }}
        onLayout={(e: any) => { sizes.current.view = e.nativeEvent.layout.height; refresh(); }}
        onContentSizeChange={(_w: number, h: number) => { sizes.current.content = h; refresh(); }}
        contentContainerStyle={contentContainerStyle}
        {...rest}
      >
        {children}
      </ScrollView>
      {st.up ? <Pressable onPress={() => ref.current?.scrollTo({ y: 0, animated: true })} style={[arrowBtn, { left: 14, bottom: 62 }]}><Text style={[arrowTxt, { fontSize: 16 }]}>▲</Text></Pressable> : null}
      {st.down ? <Pressable onPress={() => by(420)} style={[arrowBtn, { left: 14, bottom: 18 }]}><Text style={[arrowTxt, { fontSize: 16 }]}>▼</Text></Pressable> : null}
    </View>
  );
}

/** جرس ذهبي مرسوم (بدل رمز الرسالة/الإيموجي) */
export function GoldBell({ size = 24, color = GOLD }: { size?: number; color?: string }) {
  const s = size / 24;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 4 * s, height: 3 * s, borderRadius: 2 * s, backgroundColor: GOLD_DARK }} />
      <View style={{ width: 16 * s, height: 13 * s, borderTopLeftRadius: 8 * s, borderTopRightRadius: 8 * s, borderBottomLeftRadius: 2 * s, borderBottomRightRadius: 2 * s, backgroundColor: color, borderWidth: 1, borderColor: GOLD_DARK }} />
      <View style={{ width: 21 * s, height: 3 * s, borderRadius: 2 * s, backgroundColor: color, borderWidth: 1, borderColor: GOLD_DARK, marginTop: -1 }} />
      <View style={{ width: 6 * s, height: 3 * s, borderBottomLeftRadius: 3 * s, borderBottomRightRadius: 3 * s, backgroundColor: GOLD_DARK, marginTop: 0.5 }} />
    </View>
  );
}

export const SCROLL_COLORS = { GOLD, GOLD_DARK, GOLD_LIGHT, BEIGE };