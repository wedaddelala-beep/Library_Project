import { Ionicons } from './icons';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Image, ImageSourcePropType, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { COLLEGE_LOGO, UNIVERSITY_LOGO } from './brand';
import { SERVER_URL } from '../lib/server';
import { NavIcon } from './dashboards';

export type MenuItem = { key: string; label: string; badge?: number; active?: boolean; onPress?: () => void };
export type AccountItem = { label: string; onPress: () => void };

type Props = {
  logo?: ImageSourcePropType;
  roleLabel: string;
  user: any;
  menu: MenuItem[];
  active?: string;
  onSelect?: (key: string) => void;
  profile?: ReactNode;
  account?: AccountItem[];
  onLogout: () => void;
  search?: string;
  onSearch?: (v: string) => void;
  searchHint?: string;
  unread?: number;
  onBell?: () => void;
  onLang?: () => void;
  langLabel?: string;
  loading?: boolean;
  children: ReactNode;
};

export function Shell(p: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [open, setOpen] = useState(false);
  const name = p.user?.name || p.user?.username || '';
  const avatar = p.user?.avatar_url || p.user?.avatar;
  const avatarUri = avatar ? (/^(https?:|data:|file:)/.test(String(avatar)) ? String(avatar) : SERVER_URL + (String(avatar).startsWith('/') ? '' : '/') + String(avatar)) : undefined;

  const items = (
    <>
      {p.menu.map((m) => {
        const on = m.active ?? m.key === p.active;
        return (
          <TouchableOpacity key={m.key} style={[s.item, on && s.itemOn, !wide && s.chip]} onPress={() => (m.onPress ? m.onPress() : p.onSelect?.(m.key))}>
            {on && wide && <View style={s.bar} />}
            <NavIcon id={m.key + ' ' + m.label} active={on} size={20} />
            <Text style={[s.itemText, on && s.itemTextOn]}>{m.label}</Text>
            {!!m.badge && <Text style={s.badge}>{m.badge}</Text>}
          </TouchableOpacity>
        );
      })}
    </>
  );

  return (
    <View style={s.page}>
      <View style={s.header}>
        <View style={s.brand}>
          <Image source={UNIVERSITY_LOGO} style={s.logoImg} />
          <Image source={COLLEGE_LOGO} style={s.logoImg} />
          <View>
            <Text style={s.brandTitle} numberOfLines={1}>مكتبة كلية العلوم | جامعة الزنتان</Text>
            <Text style={s.muted} numberOfLines={1}>{p.roleLabel}</Text>
          </View>
        </View>
        {wide && p.onSearch && (
          <View style={s.search}>
            <Ionicons name="search-outline" size={18} color="#6B7280" />
            <TextInput style={s.searchInput} value={p.search} onChangeText={p.onSearch} placeholder={p.searchHint || 'ابحث عن كتاب، مؤلف، أو رقم الرف...'} placeholderTextColor="#A8997F" />
          </View>
        )}
        <View style={s.tools}>
          {p.onLang && <TouchableOpacity style={s.lang} onPress={p.onLang}><Text style={s.name}>{p.langLabel || 'English'}</Text></TouchableOpacity>}
          <TouchableOpacity onPress={p.onBell}>
            <NavIcon id="notices" size={24} />
            {!!p.unread && <Text style={s.bell}>{p.unread}</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={s.user} onPress={() => setOpen(!open)}>
            <View style={s.avatar}>{avatarUri ? <Image source={{ uri: avatarUri }} style={s.avatarImg} /> : <Text style={s.avatarText}>{String(name).slice(0, 1)}</Text>}</View>
            {wide && <Text style={s.name} numberOfLines={1}>{name}</Text>}
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#6B7280" />
          </TouchableOpacity>
          {open && (
            <View style={s.dropdown}>
              {(p.account || []).map((a) => (
                <TouchableOpacity key={a.label} style={s.dropItem} onPress={() => { setOpen(false); a.onPress(); }}>
                  <Text style={s.itemText}>{a.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={s.dropItem} onPress={() => { setOpen(false); p.onLogout(); }}>
                <Text style={[s.itemText, { color: '#A8321F' }]}>تسجيل الخروج</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
      <View style={[s.body, !wide && s.bodyNarrow]}>
        {wide ? (
          <View style={s.sidebar}>
            {p.profile}
            <ScrollView style={s.menu} showsVerticalScrollIndicator>{items}</ScrollView>
            <TouchableOpacity style={s.logout} onPress={p.onLogout}>
              <NavIcon id="logout" size={20} /><Text style={s.itemText}>تسجيل الخروج</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView horizontal style={s.chips} contentContainerStyle={s.chipsInner} showsHorizontalScrollIndicator={false}>{items}</ScrollView>
        )}
        {p.loading ? (
          <View style={s.center}><ActivityIndicator size="large" color="#B8860B" /></View>
        ) : (
          <ScrollView style={s.content} contentContainerStyle={s.contentInner}>
            <View style={s.inner}>{p.children}</View>
            <Text style={s.footer}>© 2026 جامعة الزنتان - عمادة شؤون المكتبات | كلية العلوم</Text>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FBF7EE' },
  header: { zIndex: 20, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: '#FFFDF9', borderBottomWidth: 1, borderColor: '#EFE3C4' },
  brand: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, flexShrink: 1 },
  logo: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: '#D9BE7E', backgroundColor: '#FBF4E2', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: '#D9BE7E', backgroundColor: '#FFFFFF' },
  brandTitle: { fontSize: 20, fontWeight: '600', color: '#382D20', textAlign: 'right' },
  search: { flex: 1, maxWidth: 520, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#E3CC93', borderRadius: 12, backgroundColor: '#FBF4E2', paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 16, textAlign: 'right' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 14, zIndex: 30 },
  lang: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: '#E3CC93' },
  bell: { position: 'absolute', top: -6, right: -8, minWidth: 18, textAlign: 'center', backgroundColor: '#C0392B', color: '#FFFFFF', borderRadius: 9, fontSize: 11, overflow: 'hidden' },
  user: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#E9D5A3', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarText: { fontSize: 18, color: '#7A5C26' },
  name: { fontSize: 16, color: '#382D20', textAlign: 'right', maxWidth: 160 },
  muted: { fontSize: 14, color: '#6B7280', textAlign: 'right' },
  dropdown: { position: 'absolute', top: 48, left: 0, minWidth: 230, backgroundColor: '#FFFDF9', borderRadius: 14, borderWidth: 1, borderColor: '#E3CC93', padding: 6, zIndex: 50 },
  dropItem: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 },
  body: { flex: 1, flexDirection: 'row-reverse' },
  bodyNarrow: { flexDirection: 'column' },
  sidebar: { width: 250, backgroundColor: '#FFFDF9', borderLeftWidth: 1, borderColor: '#EFE3C4', padding: 14, gap: 10 },
  menu: { flex: 1 },
  item: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12, marginBottom: 2 },
  itemOn: { backgroundColor: '#F8EFD8' },
  bar: { position: 'absolute', right: 0, top: 8, bottom: 8, width: 3, borderRadius: 2, backgroundColor: '#B8860B' },
  itemText: { flex: 1, fontSize: 16, fontWeight: '400', color: '#4B5563', textAlign: 'right' },
  itemTextOn: { color: '#8A6A2F' },
  badge: { backgroundColor: '#F1E1B0', color: '#7A5C26', borderRadius: 10, paddingHorizontal: 8, fontSize: 13 },
  logout: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E3CC93' },
  chips: { flexGrow: 0, borderBottomWidth: 1, borderColor: '#EFE3C4', backgroundColor: '#FFFDF9' },
  chipsInner: { flexDirection: 'row-reverse', gap: 6, padding: 8 },
  chip: { borderWidth: 1, borderColor: '#EFE3C4', marginBottom: 0 },
  content: { flex: 1 },
  contentInner: { padding: 20, gap: 16, alignItems: 'center' },
  inner: { width: '100%', maxWidth: 1100, gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  footer: { textAlign: 'center', color: '#6B7280', fontSize: 14, paddingTop: 12 },
});