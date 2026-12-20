import { SERVER_URL as SHARED_SERVER_URL, API_BASE_URL as SHARED_API_BASE_URL } from '../lib/server';
import { QRCode } from '../components/qr-code';
import LibraryScreen from './library';
import { ActivitiesPage, StudentHome } from '../components/dashboards';
import { Shell } from '../components/shell';
import { CategoriesPage, ProfilePage, ProjectsPage, SubmissionsPage } from '../components/pages';
import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { StyleSheet, View, Text as NativeText, TextInput, ScrollView, TouchableOpacity, SafeAreaView, Modal, Alert as RNAlert, Share, Linking, Image, ImageBackground, Platform, useWindowDimensions, ActivityIndicator, Pressable } from 'react-native';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, Camera } from 'expo-camera';
import { Text as RNText } from '../lib/gold-ui';
import { HScroll, VScroll, GoldBell } from '../lib/Scroll-kit';
import { GoldIcon as BaseGoldIcon, GOLD_ICONS } from '../components/icons';
import { getLanguage, setAppLanguage, useAppLanguage } from '../lib/lang';
import { MemberCard } from '../lib/shared-panels';


// ترجمة واجهات النظام محلياً دون الحاجة إلى اتصال بخدمة ترجمة خارجية.
const UI_TRANSLATIONS: Record<string, string> = {
  'الملف الشخصي':'Profile','تغيير الصورة الشخصية 📷':'Change profile photo 📷','طالب جامعة الزنتان':'University of Zintan Student',
  'رقم القيد:':'Student ID:','بحث بمسح الباركود':'Scan barcode','عرض كود الـ QR الخاص بي 📱':'Show my QR code 📱',
  'حساب طالب موثق ✔':'Verified student account ✔','تغيير كلمة المرور والخصوصية':'Change password & privacy',
  'تصفح جميع الكتب':'Browse all books','مشاريع التخرج':'Graduation projects','عرض كل الكتب':'Show all books','مفضلتي':'My favorites',
  'تنزيلاتي':'My downloads','أنشطة الكلية والمكتبة':'Faculty & library activities',
  'ابحث عن كتاب، مؤلف، مشروع، أو نشاط...':'Search for a book, author, project, or activity...',
  'ابحث عن كتاب، مشروع، نشاط...':'Search for a book, project, or activity...',
  'منظومة المكتبة - جامعة الزنتان':'Electronic Library - University of Zintan',
  'منظومة المكتبة':'Electronic Library','الأقسام':'Departments','الأقسام العلمية':'Academic Departments',
  'الكتب':'Books','جميع الكتب':'All Books','المشاريع':'Projects','الأنشطة':'Activities','عن الكلية':'About the Faculty',
  'عن الكلية والمكتبة':'About the Faculty & Library','الرئيسية':'Dashboard','لوحة التحكم':'Dashboard',
  'الصفحات':'Pages','إضافة وإدارة':'Add & Manage','حسابي':'My Account','تسجيل الخروج':'Log out',
  'تغيير كلمة المرور':'Change Password','الموظف':'Staff Member','أمين مكتبة':'Librarian',
  'إضافة كتاب':'Add Book','تعديل الكتاب':'Edit Book','عنوان الكتاب':'Book Title','المؤلف':'Author',
  'القسم العلمي':'Academic Department','تصنيف الكتاب':'Book Category','تاريخ إصدار الكتاب':'Publication Date',
  'إغلاق':'Close','حفظ':'Save','إلغاء':'Cancel','حذف':'Delete','تعديل':'Edit','قراءة':'Read',
  'تنزيل':'Download','بحث':'Search','عرض التفاصيل':'View Details','لا توجد كتب':'No books found',
  'لا توجد أقسام':'No departments found','إضافة قسم':'Add Department','إدارة الأقسام':'Manage Departments',
  'إضافة نشاط':'Add Activity','إضافة مشروع':'Add Project','عرض الكتب':'View Books','عرض المشاريع':'View Projects',
  'اسم القسم':'Department Name','الصورة':'Image','اختيار صورة':'Choose Image','رفع':'Upload',
  'الكل':'All','متاح':'Available','غير متاح':'Unavailable','منشور':'Published','بانتظار الموافقة':'Pending Approval',
  'عدد الكتب':'Number of Books','عدد المشاريع':'Number of Projects','عدد الأنشطة':'Number of Activities',
  'اللغة':'Language','English':'English','عربي':'العربية','العربية':'Arabic',
  'تاريخ الإصدار غير محدد':'Publication date not specified','غير محدد':'Not specified',
  '📖 قراءة':'📖 Read','📅 تاريخ الإصدار:':'📅 Publication date:',
  'كن أول من يقيّم الكتاب':'Be the first to rate this book','الباركود':'Barcode',
  'لم يتم العثور على الكتاب':'Book not found','مؤلف':'Author','قسم':'Department','التخصص':'Specialization','سنة النشر':'Publication Year',
  'عدد التنزيلات':'Downloads','رقم ISBN':'ISBN','الحالة':'Status','غير متاح حالياً':'Currently unavailable',
  'تم نسخ بيانات الكتاب':'Book details copied','♥ في المفضلة':'♥ In favorites','♡ المفضلة':'♡ Favorites','كل الكتب':'All Books',
  'يرجى تسجيل الدخول من جديد ثم المحاولة.':'Please sign in again and try.','تحقق من اتصال الخادم ثم أعد المحاولة.':'Check the server connection and try again.',
  'تعذر اختيار الملف':'Could not select file','تعذر حفظ الصورة في الحساب':'Could not save the profile photo','نجاح 🌟':'Success 🌟',
  'تم حفظ الصورة الشخصية في حسابك':'Your profile photo has been saved','تعذر اختيار الصورة':'Could not select image',
  'انتهت جلسة الدخول. سجّل الدخول من جديد ثم حاول رفع الملف.':'Your session expired. Sign in again before uploading.',
  'تعذر قراءة الملف المختار من الجهاز.':'Could not read the selected file.','الملف المختار غير صالح. أعد اختياره.':'The selected file is invalid. Choose it again.',
  'مسار الملف المختار غير صالح. أعد اختيار الملف.':'The selected file path is invalid. Choose it again.',
  'استلم التطبيق رداً غير مكتمل من الخادم بعد رفع الملف.':'The server returned an incomplete response after upload.',
  'أدخل عنوان الكتاب أو المشروع':'Enter the book or project title','انتهت الجلسة':'Session expired',
  'سجّل الدخول من جديد قبل إرسال الكتاب أو المشروع.':'Sign in again before submitting the book or project.',
  'تم الإرسال بنجاح 🌟':'Submitted successfully 🌟','تم إرسال العنصر إلى الإدارة للمراجعة والموافقة.':'The item was sent to the administration for review and approval.',
  'تعذر إكمال الرفع':'Upload could not be completed','تحقق من اتصال الخادم والملفات المختارة ثم أعد المحاولة.':'Check the server connection and selected files, then try again.',
  'كتاب مقابل كتاب':'Book for Book','لا يتوفر ملف PDF مرفق لهذا العنصر.':'No PDF file is attached to this item.',
  'سجّل الدخول لقراءة الملفات.':'Sign in to read files.','تعذر فتح الكتاب':'Could not open book',
  'لا تملك صلاحية قراءة هذا الكتاب حالياً.':'You are not currently allowed to read this book.',
  'تحقق من اتصال الخادم ثم حاول مرة أخرى.':'Check the server connection and try again.','لا يتوفر ملف لهذا الكتاب للتنزيل.':'No file is available to download.',
  'سجّل الدخول كطالب لتتمكن من التنزيل.':'Sign in as a student to download.','التنزيل غير متاح':'Download unavailable',
  'لا تملك صلاحية التنزيل حالياً.':'You are not currently allowed to download.','تعذر بدء التنزيل':'Could not start download',
  'اكتب موهبتك أو مشاركتك':'Enter your talent or participation','تم ✅':'Done ✅',
  
  'القسم':'Department','الكتب العلمية والمراجع المتاحة':'Available Scientific Books & References',
  'عام':'General','عنوان الكتاب أو المشروع *':'Book or Project Title *',
  'اسم المؤلف':'Author Name','تاريخ إصدار الكتاب (YYYY-MM-DD)':'Book Publication Date (YYYY-MM-DD)',
  'أسماء الطلبة المشاركين':'Participating Students','الأستاذ المشرف':'Supervisor','📁 اختيار ملف الكتاب/المشروع (PDF) *':'📁 Choose Book/Project PDF *',
  'صورة مضافة':'Image added','🖼️ إرفاق صورة غلاف للكتاب/المشروع (اختياري)':'🖼️ Attach a cover image (optional)',
  'جاري رفع الملفات وحفظ البيانات...':'Uploading files and saving data...','إرسال ونشر الملف 🚀':'Submit and Publish 🚀',
  'تم الإرسال ✉️':'Sent ✉️','تم إرسال كود التحقق بنجاح (رمز التجربة: 1234)':'Verification code sent (test code: 1234)',
  'أدخل كود التحقق (1234)':'Enter verification code (1234)','كلمة المرور الجديدة':'New Password',
  'كود التحقق غير صحيح (جرب 1234)':'Invalid verification code (try 1234)','نجح التحديث ✅':'Updated successfully ✅',
  'تم تغيير كلمة المرور بنجاح.':'Password changed successfully.','موهبتك أو نوع مشاركتك *':'Your talent or type of participation *',
  'تفاصيل عن مشاركتك (اختياري)':'Participation details (optional)','جاري الإرسال...':'Sending...','إرسال الطلب 🚀':'Submit Request 🚀',
  'تعذر الاتصال بالخادم':'Could not connect to server','العودة إلى واجهة الطالب':'Back to Student Home','⚠️ متأخر -':'⚠️ Overdue -',
  'تعذر تحميل QR':'Could not load QR','تعذر الاتصال':'Connection failed','خطأ':'Error','تنبيه':'Notice','تعذر فتح الملف':'Could not open file',
  'قسم علم التقنية الحيوية':'Biotechnology Department','قسم علم النبات':'Botany Department','قسم الكيمياء':'Chemistry Department',
  'قسم علم الحاسوب':'Computer Science Department','قسم علم البيئة':'Environmental Science Department','قسم الجيولوجيا':'Geology Department',
  'قسم الرياضيات':'Mathematics Department','قسم الأحياء الدقيقة':'Microbiology Department','قسم الفيزياء':'Physics Department',
  'قسم الإحصاء':'Statistics Department','قسم علم الحيوان':'Zoology Department','الطب والعلوم الصحية':'Medicine & Health Sciences',
  'الهندسة والتقنية':'Engineering & Technology','الزراعة والثروة الحيوانية':'Agriculture & Animal Resources','الإدارة والأعمال':'Management & Business',
  'العلوم الاجتماعية والاقتصاد':'Social Sciences & Economics','الأدب واللغة':'Literature & Languages','التاريخ والجغرافيا':'History & Geography',
  'الفنون':'Arts','الدين والفلسفة':'Religion & Philosophy','العلوم الطبيعية العامة':'General Natural Sciences','مراجع عامة':'General References',
  'كتب إسلامية':'Islamic Books','كتب علمية':'Scientific Books','علوم الفلك':'Astronomy','ثقافة عامة':'General Culture',
  'دراسات عليا':'Postgraduate Studies','أبحاث علمية':'Scientific Research','مجلات علمية':'Scientific Journals','أوراق بحثية':'Research Papers',
  'معرفة مفتوحة لكل كليات الجامعة وأقسامها':'Open knowledge for all faculties and departments',
  'بوابة المعرفة والبحث العلمي':'Gateway to Knowledge & Scientific Research',
  'منظومة المكتبة - جامعة الزنتان. توفّر المراجع الرقمية ومشاريع التخرج والأنشطة الأكاديمية لطلبة الكلية وأعضاء هيئة التدريس.':'Electronic Library - University of Zintan. It provides digital references, graduation projects, and academic activities for students and faculty members.',
  'تصفح الكتب':'Browse books','تصفح حسب القسم':'Browse by department',
  'كتاباً ومرجعاً':'books & references','قسماً علمياً':'academic departments','مشروع تخرج':'graduation project','كتاب متاح':'books available',
  'الثقافة':'Culture','اللغة الانجليزية English':'English Language','تقنية المعلومات':'Information Technology','الأدب':'Literature',
  'الفقه الإسلامي':'Islamic Jurisprudence','التاريخ':'History','الهندسة':'Engineering',
  'التنمية البشرية وتطوير الذات':'Human Development & Self Improvement','الروايات والقصص الأدبية':'Novels & Literary Stories',
  'علم الفلسفة والمنطق':'Philosophy & Logic','علوم الفلك والجيولوجيا':'Astronomy & Geology',
  'علوم سياسية وإستراتيجية':'Political & Strategic Sciences','أحياء دقيقة':'Microbiology','فيزياء':'Physics',
  '📷 بحث بمسح الباركود':'📷 Scan barcode','⭐ الكتب الأعلى تقييماً':'⭐ Top rated books',
  '📤 رفع كتاب أو مشروع':'📤 Upload a book or project','🔑 تغيير كلمة المرور والخصوصية':'🔑 Change password & privacy',
};
function translateText(value: any): any {
  if (typeof value !== 'string' || getLanguage() !== 'en') return value;
  const direct = UI_TRANSLATIONS[value] ?? UI_TRANSLATIONS[value.trim()];
  if (direct) {
    const lead = (value.match(/^\s*/) || [''])[0];
    const trail = (value.match(/\s*$/) || [''])[0];
    return lead + direct + trail;
  }
  // ترجمة العناوين المركبة مثل: الكتب (12)، مع إبقاء أسماء الكتب والبيانات المدخلة كما هي.
  const keys = Object.keys(UI_TRANSLATIONS).sort((a, b) => b.length - a.length);
  let result = value;
  for (const key of keys) {
    if (result.startsWith(key) && (result.length === key.length || /^[\s:：()（）0-9📚🎓🔬⬇✔⏳]/u.test(result.slice(key.length)))) {
      result = UI_TRANSLATIONS[key] + result.slice(key.length);
      break;
    }
  }
  return result;
}
function translateNode(node: any): any {
  if (typeof node === 'string') return translateText(node);
  if (Array.isArray(node)) return node.map(translateNode);
  if (React.isValidElement(node) && (node as any).props?.children !== undefined) {
    return React.cloneElement(node as any, undefined, translateNode((node as any).props.children));
  }
  return node;
}
function Text(props: any) {
  useAppLanguage();
  const { children, ...rest } = props;
  return <RNText {...rest}>{translateNode(children)}</RNText>;
}
// أيقونة ذكية: إن وُجد الاسم ضمن الأيقونات الذهبية تُستخدم، وإلا يُعرض الرمز التعبيري المناسب لمعناها
const SEM_ICONS: Record<string, string> = {
  graduationCap: '🎓', folder: '📚', chart: '📊', user: '👤', calendar: '📅', search: '🔍', clock: '⏳', globe: '🌐',
  card: '🪪', gallery: '🗂️', checklist: '🛠️', notes: '📥', location: '📍', email: '✉️', check: '✔️', chat: '💬', camera: '📷',
};
function GoldIcon(props: any) {
  const { name, size = 24 } = props;
  const glyph = SEM_ICONS[name] || name;
  return <NativeText style={{ fontSize: Math.round(size * 0.85), textAlign: 'center' }}>{glyph}</NativeText>;
}
function TranslatedTextInput(props: any) {
  useAppLanguage();
  return <TextInput {...props} placeholder={translateText(props.placeholder)} />;
}

// Alert.alert لا يعمل على الويب في React Native؛ هذا البديل يعمل على الويب والهاتف معاً
const Alert = {
  alert: (title: string, msg?: string, buttons?: any) => {
    if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.alert(msg ? `${translateText(title)}\n${translateText(msg)}` : translateText(title)); }
    else RNAlert.alert(translateText(title), translateText(msg), buttons);
  },
};

// استخدم عنوان الجهاز الذي فتح التطبيق على الويب، أو عنوان Expo على الهاتف.
const API_BASE_URL = SHARED_API_BASE_URL;
const SERVER_URL = SHARED_SERVER_URL;

const DEPARTMENTS = [
  'قسم علم التقنية الحيوية', 'قسم علم النبات', 'قسم الكيمياء',
  'قسم علم الحاسوب', 'قسم علم البيئة', 'قسم الجيولوجيا',
  'قسم الرياضيات', 'قسم الأحياء الدقيقة', 'قسم الفيزياء',
  'قسم الإحصاء', 'قسم علم الحيوان',
  'الطب والعلوم الصحية', 'الهندسة والتقنية', 'الزراعة والثروة الحيوانية', 'الإدارة والأعمال',
  'العلوم الاجتماعية والاقتصاد', 'الأدب واللغة', 'التاريخ والجغرافيا', 'الفنون', 'الدين والفلسفة',
  'العلوم الطبيعية العامة', 'مراجع عامة',
  'كتب إسلامية', 'كتب علمية', 'علوم الفلك', 'ثقافة عامة', 'دراسات عليا', 'أبحاث علمية', 'مجلات علمية', 'أوراق بحثية'
];

/* ===== اختيار التاريخ: يوم + شهر + سنة ===== */
const MONTHS_DMY = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

type DmyProps = { value?: string; onChange: (v: string) => void; minYear?: number; maxYear?: number };

const dmyPad = (n: number) => String(n).padStart(2, '0');
const dmyDaysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

function DateDMY({ value, onChange, minYear = 1950, maxYear = new Date().getFullYear() }: DmyProps) {
  const now = new Date();
  const m0 = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  const y = m0 ? Number(m0[1]) : now.getFullYear();
  const mo = m0 ? Number(m0[2]) : 1;
  const d = m0 ? Number(m0[3]) : 1;
  const [open, setOpen] = useState<'d' | 'm' | 'y' | null>(null);

  const commit = (yy: number, mm: number, dd: number) => {
    const safeD = Math.min(dd, dmyDaysIn(yy, mm));
    onChange(`${yy}-${dmyPad(mm)}-${dmyPad(safeD)}`);
  };

  const years: number[] = [];
  for (let i = maxYear; i >= minYear; i--) years.push(i);
  const days = Array.from({ length: dmyDaysIn(y, mo) }, (_, i) => i + 1);

  const Box = ({ k, label, val }: { k: 'd' | 'm' | 'y'; label: string; val: string }) => (
    <View style={{ flex: k === 'm' ? 1.4 : 1 }}>
      <Text style={dmyStyles.lbl}>{label}</Text>
      <TouchableOpacity onPress={() => setOpen(open === k ? null : k)} style={[dmyStyles.box, open === k && dmyStyles.boxOn]}>
        <Text style={dmyStyles.boxTxt}>{val}</Text>
        <Text style={dmyStyles.caret}>{open === k ? '▲' : '▼'}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
        <Box k="d" label="اليوم" val={dmyPad(d)} />
        <Box k="m" label="الشهر" val={MONTHS_DMY[mo - 1]} />
        <Box k="y" label="السنة" val={String(y)} />
      </View>
      {open ? (
        <View style={dmyStyles.list}>
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 170 }}
            contentContainerStyle={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, padding: 8 }}>
            {open === 'd' && days.map((n) => (
              <TouchableOpacity key={n} style={[dmyStyles.chip, n === d && dmyStyles.chipOn]} onPress={() => { commit(y, mo, n); setOpen(null); }}>
                <Text style={[dmyStyles.chipTxt, n === d && dmyStyles.chipTxtOn]}>{dmyPad(n)}</Text>
              </TouchableOpacity>
            ))}
            {open === 'm' && MONTHS_DMY.map((name, i) => (
              <TouchableOpacity key={name} style={[dmyStyles.chip, i + 1 === mo && dmyStyles.chipOn]} onPress={() => { commit(y, i + 1, d); setOpen(null); }}>
                <Text style={[dmyStyles.chipTxt, i + 1 === mo && dmyStyles.chipTxtOn]}>{name}</Text>
              </TouchableOpacity>
            ))}
            {open === 'y' && years.map((n) => (
              <TouchableOpacity key={n} style={[dmyStyles.chip, n === y && dmyStyles.chipOn]} onPress={() => { commit(n, mo, d); setOpen(null); }}>
                <Text style={[dmyStyles.chipTxt, n === y && dmyStyles.chipTxtOn]}>{n}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const dmyStyles = StyleSheet.create({
  lbl: { fontSize: 13, fontWeight: '700', color: '#6B5D49', textAlign: 'right', marginBottom: 4 },
  box: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: '#D4B46A', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 10 },
  boxOn: { backgroundColor: '#F6EFE2', borderColor: '#9C7638' },
  boxTxt: { fontSize: 15, fontWeight: '700', color: '#382D20' },
  caret: { fontSize: 10, color: '#9C7638' },
  list: { marginTop: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D4B46A', borderRadius: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: '#E3CD9A', backgroundColor: '#FCF9F3' },
  chipOn: { backgroundColor: '#F1E5CC', borderColor: '#9C7638' },
  chipTxt: { fontSize: 14, fontWeight: '600', color: '#6B5D49' },
  chipTxtOn: { color: '#6B4E1E', fontWeight: '800' },
});


const C = {
  bg: '#FFFFFF', card: '#FCF9F3', border: '#D4B46A', soft: '#F8F2E6',
  primary: '#9C7638', dark: '#382D20', muted: '#6B5D49',
  green: '#A9822F', red: '#8A5A22', gold: '#C4A258', blue: '#9C7638',
};

const resolveUrl = (url: string) => {
  if (!url) return '';
  const value = String(url).trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(value)) return value;
  // توحيد المسارات القديمة والجديدة: /uploads/x و uploads/x و x.
  const fileName = value.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');
  return fileName ? `${SERVER_URL}/uploads/${fileName}` : '';
};

// ترويسة المصادقة (التوكن يُحفظ مع بيانات المستخدم عند تسجيل الدخول)
const authHeader = (u: any): Record<string, string> => (u?.token ? { Authorization: `Bearer ${u.token}` } : {});



// ======================= تقييم + مفضلة + إشعارات + الباركود =======================
const T = {
  bg: '#FFFFFF', bgSoft: '#F8F2E6', card: '#FCF9F3', border: '#D4B46A', gold: '#9C7638', goldDark: '#6F552F',
  goldLight: '#C4A258', beigeBtn: '#F1E5CC', text: '#382D20', muted: '#6B5D49', danger: '#8A5A22',
};

/**
 * ميزات الطالب: تقييم الكتب + المفضلة + الإشعارات + البحث بمسح الباركود
 * الاستخدام في home.tsx:   const prefs = useBookPrefs(API_BASE_URL, userData?.token);
 */
const authH = (token?: string): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

/* ---------- حالة التقييم والمفضلة ---------- */
export function useBookPrefs(api: string, token?: string) {
  const [favs, setFavs] = useState<number[]>([]);
  const [mine, setMine] = useState<Record<string, number>>({});
  const [agg, setAgg] = useState<Record<string, { avg: number; count: number }>>({});

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      const [f, r] = await Promise.all([
        fetch(`${api}/me/favorites`, { headers: authH(token) }),
        fetch(`${api}/me/ratings`, { headers: authH(token) }),
      ]);
      if (f.ok) setFavs(await f.json());
      if (r.ok) setMine(await r.json());
    } catch {}
  }, [api, token]);
  useEffect(() => { reload(); }, [reload]);

  const toggleFav = async (id: number) => {
    const on = favs.includes(id);
    setFavs((p) => (on ? p.filter((x) => x !== id) : [id, ...p]));
    try { await fetch(`${api}/books/${id}/favorite`, { method: on ? 'DELETE' : 'POST', headers: authH(token) }); } catch {}
  };
  const rate = async (id: number, n: number) => {
    setMine((p) => ({ ...p, [String(id)]: n }));
    try {
      const r = await fetch(`${api}/books/${id}/rate`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authH(token) }, body: JSON.stringify({ rating: n }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setAgg((p) => ({ ...p, [String(id)]: { avg: Number(j.avg_rating), count: Number(j.ratings_count) } }));
    } catch {}
  };
  return { favs, mine, agg, toggleFav, rate, reload };
}
export type BookPrefs = ReturnType<typeof useBookPrefs>;

/* ---------- نجوم + قلب المفضلة داخل بطاقة الكتاب ---------- */
export function BookExtras({ book, prefs }: { book: any; prefs: BookPrefs }) {
  const id = Number(book.id);
  const my = prefs.mine[String(id)] || 0;
  const a = prefs.agg[String(id)];
  const avg = a ? a.avg : Number(book.avg_rating || 0);
  const count = a ? a.count : Number(book.ratings_count || 0);
  const isFav = prefs.favs.includes(id);
  return (
    <View style={ex.wrap}>
      <View style={ex.starsRow}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => prefs.rate(id, n)} hitSlop={4}>
            <NativeText style={[ex.star, { color: n <= my ? '#B8892F' : '#CDBB98' }]}>{n <= my ? '★' : '☆'}</NativeText>
          </Pressable>
        ))}
        <Pressable onPress={() => prefs.toggleFav(id)} hitSlop={6} style={{ marginStart: 8 }}>
          <Text style={[ex.heart, { color: isFav ? '#8A5A22' : '#B9A87C' }]}>{isFav ? '♥' : '♡'}</Text>
        </Pressable>
      </View>
      <NativeText style={ex.avg}>{count > 0 ? `★ ${avg.toFixed(1)} (${count} ${getLanguage() === 'en' ? 'ratings' : 'تقييم'})` : 'كن أول من يقيّم الكتاب'}</NativeText>
    </View>
  );
}

/* ---------- جرس الإشعارات ---------- */
export function NotificationsBell({ api, token }: { api: string; token?: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`${api}/me/notifications`, { headers: authH(token) });
      if (r.ok) { const j = await r.json(); setItems(j.items || []); setUnread(j.unread || 0); }
    } catch {}
  }, [api, token]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const show = async () => {
    setOpen(true); setLoading(true);
    await load(); setLoading(false);
    if (unread > 0) {
      try { await fetch(`${api}/me/notifications/read`, { method: 'PUT', headers: authH(token) }); setUnread(0); } catch {}
    }
  };
  const fmt = (iso: string) => { try { return new Date(iso).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } };

  return (
    <>
      <Pressable onPress={show} style={ex.bell}>
        <GoldBell size={26} />
        {unread > 0 ? <View style={ex.dot}><Text style={ex.dotTxt}>{unread > 9 ? '9+' : unread}</Text></View> : null}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={ex.overlay} onPress={() => setOpen(false)}>
          <Pressable style={ex.sheet} onPress={() => {}}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}><GoldBell size={22} /><Text style={[ex.title, { marginBottom: 0 }]}>الإشعارات</Text></View>
            {loading ? <ActivityIndicator color={T.gold} /> : items.length === 0 ? (
              <Text style={ex.empty}>لا توجد إشعارات حالياً.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 380 }}>
                {items.map((n) => (
                  <View key={n.id} style={[ex.note, !n.IsRead && { backgroundColor: '#F1E5CC', borderColor: T.gold }]}>
                    <Text style={ex.noteTitle}>{n.Title}</Text>
                    {n.Body ? <Text style={ex.noteBody}>{n.Body}</Text> : null}
                    <Text style={ex.noteTime}>{fmt(n.CreatedAt)}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
            <Pressable onPress={() => setOpen(false)} style={ex.closeBtn}><Text style={ex.closeTxt}>إغلاق</Text></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

/* ---------- الكتب الأعلى تقييماً من الطلبة ---------- */
export function RatedBooksSection({ books, resolveUrl, onOpen }: { books: any[]; resolveUrl: (u: string) => string; onOpen?: (b: any) => void }) {
  const list = [...(books || [])].filter(b => Number(b.ratings_count || 0) > 0).sort((a,b) => Number(b.avg_rating || 0)-Number(a.avg_rating || 0) || Number(b.ratings_count || 0)-Number(a.ratings_count || 0)).slice(0,8);
  if (!list.length) return null;
  return <View style={ex.section}><Text style={ex.secTitle}>⭐ الكتب الأعلى تقييماً</Text><HScroll rtl contentContainerStyle={{ gap: 12, flexDirection: 'row-reverse', paddingVertical: 6 }}>{list.map((b,i)=><Pressable key={b.id} onPress={()=>onOpen?.(b)} style={ex.topCard}><View style={ex.rank}><Text style={ex.rankTxt}>{i+1}</Text></View>{b.image_url ? <Image source={{uri:resolveUrl(b.image_url)}} style={ex.cover}/> : <View style={[ex.cover,ex.coverMock]}><Text style={{fontSize:30}}>📘</Text></View>}<Text style={ex.topTitle} numberOfLines={2}>{b.Title}</Text><Text style={ex.topMeta}>⭐ {Number(b.avg_rating).toFixed(1)} · {b.ratings_count} {getLanguage() === 'en' ? 'ratings' : 'تقييم'}</Text></Pressable>)}</HScroll></View>;
}

/* ---------- البحث عن كتاب بمسح الباركود ---------- */
export function BarcodeSearch({ api, visible, onClose, onFound }: { api: string; visible: boolean; onClose: () => void; onFound: (book: any) => void }) {
  const lock = useRef(false);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    lock.current = false;
    Camera.requestCameraPermissionsAsync().then((r) => setGranted(r.status === 'granted')).catch(() => setGranted(false));
  }, [visible]);

  const notify = (m: string) => (Platform.OS === 'web' ? window.alert(m) : Alert.alert('الباركود', m));

  const handle = async (code: string) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const r = await fetch(`${api}/books/barcode/${encodeURIComponent(code)}`);
      const j = await r.json().catch(() => ({}));
      if (r.ok) { onClose(); onFound(j); }
      else { notify(j.error || 'لم يتم العثور على الكتاب'); lock.current = false; }
    } catch { notify('تعذر الاتصال بالخادم'); lock.current = false; }
    setBusy(false);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: T.bg }}>
        <Text style={[ex.title, { marginTop: 40 }]}>📷 امسح باركود الكتاب (ISBN)</Text>
        {granted === false ? <Text style={ex.empty}>يلزم السماح باستخدام الكاميرا من إعدادات الجهاز/المتصفح.</Text> : (
          <View style={{ flex: 1, margin: 16, borderRadius: 24, overflow: 'hidden', borderWidth: 2, borderColor: T.gold }}>
            <CameraView style={{ flex: 1 }} facing="back"
              onBarcodeScanned={({ data }: { data: string }) => handle(data)}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'code128', 'code39'] }} />
            {busy ? <View style={ex.busy}><ActivityIndicator color="#fff" size="large" /></View> : null}
          </View>
        )}
        <Pressable onPress={onClose} style={[ex.closeBtn, { margin: 16 }]}><Text style={ex.closeTxt}>إغلاق</Text></Pressable>
      </View>
    </Modal>
  );
}

const ex = StyleSheet.create({
  wrap: { alignItems: 'center', marginBottom: 8 },
  starsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  star: { fontSize: 24, marginHorizontal: 1 },
  heart: { fontSize: 26 },
  avg: { fontSize: 12, color: T.muted, fontWeight: 'bold', marginTop: 2 },
  bell: { width: 46, height: 46, borderRadius: 23, backgroundColor: T.beigeBtn, borderWidth: 1, borderColor: T.gold, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -4, end: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: T.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  dotTxt: { color: '#fff', fontSize: 11, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(60,44,20,0.55)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  sheet: { width: '100%', maxWidth: 480, backgroundColor: T.card, borderRadius: 24, padding: 18, borderWidth: 1, borderColor: T.border },
  title: { fontSize: 20, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginBottom: 12 },
  empty: { fontSize: 16, color: T.muted, textAlign: 'center', padding: 24 },
  note: { borderWidth: 1, borderColor: T.border, borderRadius: 16, padding: 12, marginBottom: 8, backgroundColor: T.bgSoft },
  noteTitle: { fontSize: 16, fontWeight: '900', color: T.goldDark, textAlign: 'right' },
  noteBody: { fontSize: 14, color: T.text, textAlign: 'right', marginTop: 4, lineHeight: 22 },
  noteTime: { fontSize: 12, color: T.muted, textAlign: 'right', marginTop: 4 },
  closeBtn: { backgroundColor: '#F1E5CC', borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: T.goldLight },
  closeTxt: { color: '#6B4E1E', fontWeight: '900', fontSize: 16 },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  section: { backgroundColor: T.card, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: T.border, marginBottom: 14 },
  secTitle: { fontSize: 18, fontWeight: '900', color: T.goldDark, textAlign: 'right', marginBottom: 8 },
  topCard: { width: 150, backgroundColor: T.bgSoft, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: T.border, alignItems: 'center' },
  rank: { position: 'absolute', top: 6, start: 6, zIndex: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: '#F1E5CC', alignItems: 'center', borderWidth: 1, borderColor: '#D6B76D', justifyContent: 'center' },
  rankTxt: { color: '#6B4E1E', fontWeight: '900', fontSize: 13 },
  cover: { width: '100%', height: 110, borderRadius: 12, backgroundColor: T.bg },
  coverMock: { alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 14, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginTop: 8 },
  topMeta: { fontSize: 12, color: T.muted, fontWeight: 'bold', marginTop: 4 },
});

/* ======================= واجهة الكتب الجديدة: بطاقة كتاب + تفاصيل + الأقسام ======================= */
const nb = StyleSheet.create({
  nCard: { backgroundColor: '#FCF9F3', borderRadius: 14, paddingHorizontal: 5, paddingTop: 6, paddingBottom: 8, borderWidth: 1, borderColor: T.border, alignItems: 'center',
    shadowColor: '#8A6420', shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  nStars: { width: '100%', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 1, marginBottom: 4, paddingHorizontal: 3 },
  nStarsTxt: { fontSize: 17, fontWeight: 'bold', lineHeight: 20 },
  nStarsCount: { fontSize: 10, color: T.muted, fontWeight: 'bold', marginStart: 3 },
  nFrame: { width: '100%', backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: T.border, padding: 2, overflow: 'visible' },
  nCover: { width: '100%', height: 190, borderRadius: 6 },
  dlDot: { position: 'absolute', bottom: -10, alignSelf: 'center', backgroundColor: '#F1E5CC', borderColor: T.gold, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 12 },
  dlDotTxt: { color: T.goldDark, fontSize: 11, fontWeight: '900' },
  nTitle: { fontSize: 14, color: T.text, textAlign: 'center', marginTop: 16, minHeight: 36, fontWeight: '700', paddingHorizontal: 3 },
  nDate: { fontSize: 10, color: T.goldDark, textAlign: 'center', fontWeight: '800', marginTop: 3 },
  nAuthor: { fontSize: 12, color: T.gold, fontWeight: 'bold', marginTop: 4, textAlign: 'center' },
  pageBar: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, backgroundColor: T.card, borderBottomWidth: 1, borderBottomColor: T.border },
  pageBarTitle: { fontSize: 17, fontWeight: '900', color: T.goldDark, flex: 1, textAlign: 'right', marginRight: 10 },
  backBtn: { backgroundColor: '#F1E5CC', borderColor: T.gold, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 7 },
  backTxt: { color: T.goldDark, fontWeight: '900' },
  pageCard: { width: '100%', maxWidth: 820, backgroundColor: '#FCF9F3', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: T.border },
  qrWrap: { marginTop: 22, backgroundColor: '#fff', padding: 6, borderRadius: 10, borderWidth: 1, borderColor: T.border },
  detailColon: { fontSize: 14, color: T.muted, marginHorizontal: 6 },
  actionsRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  aBtnGold: { backgroundColor: '#F1E5CC', borderColor: T.goldLight, borderWidth: 1, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  aBtnGoldTxt: { color: '#6B4E1E', fontWeight: '900', fontSize: 14 },
  aBtn: { backgroundColor: '#F1E5CC', borderColor: T.gold, borderWidth: 1, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  aBtnTxt: { color: T.goldDark, fontWeight: '900', fontSize: 14 },
  card: { width: '48%', backgroundColor: '#FCF9F3', borderRadius: 18, padding: 10, borderWidth: 1, borderColor: T.border, alignItems: 'center',
    shadowColor: '#8A6420', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  cover: { width: '100%', height: 170, borderRadius: 12, backgroundColor: T.bg },
  coverMock: { width: '100%', height: 170, borderRadius: 12, backgroundColor: '#EBE1CF', alignItems: 'center', justifyContent: 'center', padding: 8 },
  ribbon: { position: 'absolute', top: 10, left: -6, backgroundColor: '#8A5A22', paddingHorizontal: 12, paddingVertical: 3, borderTopRightRadius: 6, borderBottomRightRadius: 6, elevation: 3 },
  ribbonTxt: { color: '#fff', fontSize: 12, fontWeight: '900' },
  unavailOverlay: { position: 'absolute', left: 2, right: 2, bottom: 2, backgroundColor: 'rgba(90,60,20,0.88)', paddingVertical: 6, alignItems: 'center', borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  unavailOverlayTxt: { color: '#fff', fontSize: 14, fontWeight: '900' },
  unavailOverlaySub: { color: '#F1E5CC', fontSize: 11, fontWeight: 'bold' },
  sticker: { position: 'absolute', bottom: 8, right: 8, backgroundColor: '#F1E5CC', borderColor: T.gold, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  stickerTxt: { color: T.goldDark, fontSize: 11, fontWeight: '900' },
  title: { fontSize: 14, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginTop: 8, minHeight: 36 },
  meta: { fontSize: 12, color: T.muted, textAlign: 'center', marginTop: 2 },
  rate: { fontSize: 12, color: T.gold, fontWeight: 'bold', marginTop: 4 },
  note: { fontSize: 11, color: '#8A5A22', textAlign: 'center', marginTop: 4, fontWeight: 'bold' },
  btnRow: { flexDirection: 'row-reverse', gap: 6, width: '100%', marginTop: 8 },
  btnGold: { flex: 1, backgroundColor: '#F1E5CC', borderRadius: 10, paddingVertical: 7, alignItems: 'center', borderWidth: 1, borderColor: T.goldLight },
  btnBeige: { flex: 1, backgroundColor: '#F1E5CC', borderRadius: 10, paddingVertical: 7, alignItems: 'center', borderWidth: 1, borderColor: T.gold },
  btnGoldTxt: { color: '#6B4E1E', fontWeight: '900', fontSize: 13 },
  btnBeigeTxt: { color: T.goldDark, fontWeight: '900', fontSize: 13 },
  dis: { opacity: 0.45 },
  tabsBar: { width: '100%', maxWidth: 1500, backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 1, borderColor: T.border, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 15,
    shadowColor: '#8A6420', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  tabsRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 2 },
  tabChip: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 17, borderRadius: 22, backgroundColor: '#F1E5CC', borderWidth: 1, borderColor: T.border },
  tabChipOn: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' },
  tabChipTxt: { fontSize: 14, fontWeight: '800', color: T.goldDark, maxWidth: 150 },
  tabCount: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center' },
  tabCountTxt: { fontSize: 11, fontWeight: '900', color: T.muted },
  catCard: { width: 120, backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 1, borderColor: T.border, padding: 8, alignItems: 'center' },
  catCardOn: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' },
  catImg: { width: 100, height: 70, borderRadius: 10, backgroundColor: '#EBE1CF' },
  catName: { fontSize: 13, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginTop: 6, minHeight: 34 },
  catCount: { fontSize: 11, color: T.muted, fontWeight: 'bold' },
  searchBox: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: T.bgSoft, borderRadius: 14, borderWidth: 1, borderColor: T.border, paddingHorizontal: 12, marginTop: 10 },
  searchInput: { flex: 1, textAlign: 'right', paddingVertical: 9, fontSize: 14, color: T.text },
  detailBox: { width: '100%', maxWidth: 620, maxHeight: '92%', backgroundColor: '#FCF9F3', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: T.border },
  detailRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', paddingVertical: 6 },
  detailKey: { fontSize: 14, color: T.muted, fontWeight: 'bold', minWidth: 90, textAlign: 'right' },
  detailVal: { fontSize: 14, color: T.goldDark, fontWeight: 'bold', flex: 1, textAlign: 'right' },
  detailTitle: { fontSize: 20, fontWeight: '900', color: T.goldDark, textAlign: 'right' },
  unavailBanner: { backgroundColor: '#F6EFE2', borderColor: '#8A5A22', borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 10 },
  simChip: { width: 96, alignItems: 'center' },
  simImg: { width: 80, height: 104, borderRadius: 8, backgroundColor: '#EBE1CF' },
});

function CategoriesSection({ categories, selected, onSelect, search, onSearch, total, resolveUrl }: any) {
  if (!categories || categories.length === 0) return null;
  const sel = categories.find((c: any) => c.id === selected);
  // ترتيب أبجدي عربي ثابت
  const sorted = [...categories].sort((a: any, b: any) => String(a.Name || '').localeCompare(String(b.Name || ''), 'ar'));
  const Chip = ({ label, count, on, onPress, icon, imageUrl }: any) => (
    <Pressable onPress={onPress} style={({ pressed }: any) => [{ alignItems: 'center', width: 104, gap: 5, opacity: pressed ? 0.85 : 1 }]}>
      {imageUrl ? (
        <Image source={{ uri: resolveUrl(imageUrl) }} style={{ width: 68, height: 68, borderRadius: 34, borderWidth: on ? 2.5 : 1, borderColor: on ? '#C9A24A' : T.border, backgroundColor: '#EBE1CF' }} resizeMode="cover" />
      ) : (
        <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: on ? '#F1E5CC' : '#F6EFE2', borderWidth: on ? 2.5 : 1, borderColor: on ? '#C9A24A' : T.border, alignItems: 'center', justifyContent: 'center' }}>
          <GoldIcon name={icon === 'folder' ? '📚' : '🗂️'} size={40} />
        </View>
      )}
      <Text style={[nb.tabChipTxt, on && { color: '#6B4E1E' }, { maxWidth: 100, textAlign: 'center' }]} numberOfLines={1}>{label}</Text>
      <View style={[nb.tabCount, on && { backgroundColor: '#F1E5CC' }]}>
        <Text style={[nb.tabCountTxt, on && { color: '#6B4E1E' }]}>{count}</Text>
      </View>
    </Pressable>
  );
  return (
    <View style={nb.tabsBar}>
      <Text style={{ color: '#6B4E1E', fontWeight: '900', fontSize: 16, textAlign: 'center', marginBottom: 8 }}>تصفح حسب القسم</Text>
      <HScroll rtl contentContainerStyle={nb.tabsRow}>
        <Chip icon="folder" label="كل الكتب" count={total} on={selected == null} onPress={() => onSelect(null)} />
        {sorted.map((c: any) => (
          <Chip key={c.id} icon="folder" imageUrl={c.image_url} label={c.Name} count={c.books_count || 0} on={selected === c.id} onPress={() => onSelect(c.id)} />
        ))}
      </HScroll>
      {sel ? (
        <View style={nb.searchBox}>
          <GoldIcon name="search" size={22} />
          <TranslatedTextInput style={nb.searchInput} value={search} onChangeText={onSearch} placeholder={`ابحث داخل قسم «${sel.Name}»...`} placeholderTextColor="#A69B88" />
          {search ? <TouchableOpacity onPress={() => onSearch('')}><Text style={{ color: T.muted }}>✕</Text></TouchableOpacity> : null}
        </View>
      ) : null}
    </View>
  );
}

export default function StudentHomeScreen() {
  const language = useAppLanguage();
  const toggleLanguage = () => setAppLanguage(language === 'ar' ? 'en' : 'ar');
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const [books, setBooks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [userData, setUserData] = useState<any>(null);
  const [modalType, setModalType] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // رفع الكتب والمشاريع مع دعم اختيار ملف PDF وصورة الغلاف اختياريًا
  const [uploadType, setUploadType] = useState<'book' | 'project'>('book');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [uploadIssueDate, setUploadIssueDate] = useState(`${new Date().getFullYear()}-01-01`);
  const [uploadDept, setUploadDept] = useState(DEPARTMENTS[3]);
  const [uploadStudents, setUploadStudents] = useState('');
  const [uploadSupervisor, setUploadSupervisor] = useState('');
  const [pickedFile, setPickedFile] = useState<any>(null);
  const [pickedImage, setPickedImage] = useState<any>(null);
  const [uploading, setUploading] = useState(false);

  // صورة الطالب الشخصية
  const [studentAvatar, setStudentAvatar] = useState<string | null>(null);

  const [passModal, setPassModal] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [qrModal, setQrModal] = useState(false);
  const [studentQr, setStudentQr] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const uploadFileToServer = async (fileObj: any): Promise<string> => {
    if (!fileObj) return '';
    if (!userData?.token) throw new Error('انتهت جلسة الدخول. سجّل الدخول من جديد ثم حاول رفع الملف.');

    const form = new FormData();
    const fileName = safeFileName(fileObj, fileObj.mimeType || '');

    if (Platform.OS === 'web') {
      let blob: Blob;
      if (fileObj.file instanceof Blob) {
        blob = fileObj.file;
      } else if (fileObj.uri) {
        const fileResponse = await fetch(fileObj.uri);
        if (!fileResponse.ok) throw new Error('تعذر قراءة الملف المختار من الجهاز.');
        blob = await fileResponse.blob();
      } else {
        throw new Error('الملف المختار غير صالح. أعد اختياره.');
      }
      form.append('file', blob, fileName);
    } else {
      if (!fileObj.uri) throw new Error('مسار الملف المختار غير صالح. أعد اختيار الملف.');
      const mimeType = fileObj.mimeType || (fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' :
        /\.(png)$/i.test(fileName) ? 'image/png' : /\.(jpe?g)$/i.test(fileName) ? 'image/jpeg' : 'application/octet-stream');
      form.append('file', { uri: fileObj.uri, name: fileName, type: mimeType } as any);
    }

    const response = await fetch(`${API_BASE_URL}/upload`, {
      method: 'POST',
      headers: authHeader(userData),
      body: form,
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `فشل رفع الملف (HTTP ${response.status})`);
    if (!data.url) throw new Error('استلم التطبيق رداً غير مكتمل من الخادم بعد رفع الملف.');
    return String(data.url);
  };

  const loadStudentQr = useCallback(async () => {
    if (!userData?.token) return;
    setQrLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/me/qr`, { headers: authHeader(userData) });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.qr) setStudentQr(String(data.qr));
      else Alert.alert('تعذر تحميل QR', data.error || 'يرجى تسجيل الدخول من جديد ثم المحاولة.');
    } catch { Alert.alert('تعذر الاتصال', 'تحقق من اتصال الخادم ثم أعد المحاولة.'); }
    finally { setQrLoading(false); }
  }, [userData?.token]);
  const [scanVisible, setScanVisible] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const prefs = useBookPrefs(API_BASE_URL, userData?.token);
  const [categories, setCategories] = useState<any[]>([]);
  const [uploadCategoryId, setUploadCategoryId] = useState<number | null>(null);
  const [view, setView] = useState<'books' | 'projects'>('books');
  const [section, setSection] = useState('home');
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!userData?.token) return;
    fetch(`${API_BASE_URL}/me/notifications`, { headers: { Authorization: `Bearer ${userData.token}` } })
      .then((r) => r.json()).then((d) => setUnread((d.items || []).filter((n: any) => !n.IsRead).length)).catch(() => {});
  }, [userData, section]);
  const [category, setCategory] = useState('');
  const [selCat, setSelCat] = useState<number | null>(null);
  const [catSearch, setCatSearch] = useState('');
  useEffect(() => { if (categories.length && !categories.some((c: any) => Number(c.id) === Number(uploadCategoryId))) setUploadCategoryId(Number(categories[0].id)); }, [categories, uploadCategoryId]);
  const [detailBook, setDetailBook] = useState<any>(null);
  const [credits, setCredits] = useState<any>(null);
  const [partActivity, setPartActivity] = useState<any>(null);
  const [partTalent, setPartTalent] = useState('');
  const [partText, setPartText] = useState('');
  const [partBusy, setPartBusy] = useState(false);
  const [partImage, setPartImage] = useState<any>(null);

  const fetchData = async () => {
    try {
      const stored = await AsyncStorage.getItem('userData');
      if (stored) {
        const parsed = JSON.parse(stored);
        setUserData(parsed);
        if (parsed.avatar_url || parsed.avatar) setStudentAvatar(parsed.avatar_url || parsed.avatar);
        if (parsed.id) {
        }
      }

      const resBooks = await fetch(`${API_BASE_URL}/books`);
      if (resBooks.ok) setBooks(await resBooks.json());

      const resAct = await fetch(`${API_BASE_URL}/activities`);
      if (resAct.ok) setActivities(await resAct.json());

      try {
        const resCat = await fetch(`${API_BASE_URL}/categories`);
        if (resCat.ok) setCategories(await resCat.json());
      } catch (e) {}
    } catch (e) { console.log(e); }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));

  // اختيار ملف PDF أو مستند
  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setPickedFile(result.assets[0]);
      }
    } catch (e) { Alert.alert('خطأ', 'تعذر اختيار الملف'); }
  };

  // اختيار صورة الغلاف للكتاب أو المشروع أو صورة الطالب الشخصية
  const pickImageFile = async (isAvatar = false) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        if (isAvatar) {
          const uploadedUrl = await uploadFileToServer(result.assets[0]);
          const profileRes = await fetch(`${API_BASE_URL}/me/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', ...authHeader(userData) },
            body: JSON.stringify({ avatar_url: uploadedUrl }),
          });
          const profileData = await profileRes.json().catch(() => ({}));
          if (!profileRes.ok) throw new Error(profileData.error || 'تعذر حفظ الصورة في الحساب');
          setStudentAvatar(uploadedUrl);
          const updatedUser = { ...userData, avatar: uploadedUrl, avatar_url: uploadedUrl };
          setUserData(updatedUser);
          await AsyncStorage.setItem('userData', JSON.stringify(updatedUser));
          Alert.alert('نجاح 🌟', 'تم حفظ الصورة الشخصية في حسابك');
        } else {
          setPickedImage(result.assets[0]);
        }
      }
    } catch (e) { Alert.alert('خطأ', 'تعذر اختيار الصورة'); }
  };

  const MIME_EXT: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'application/pdf': 'pdf', 'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  };
  const safeFileName = (f: any, blobType?: string) => {
    const raw: string = f.name || f.fileName || (f.uri ? String(f.uri).split('?')[0].split('/').pop() : '') || '';
    if (/\.[A-Za-z0-9]{2,5}$/.test(raw)) return raw;
    const mime = f.mimeType || blobType || '';
    return `${raw || 'upload'}.${MIME_EXT[mime] || 'jpg'}`;
  };



  // الملفات المحمية تُفتح بالتوكن حتى لا يمكن تجاوز شرط "كتاب مقابل كتاب" بمعرفة الرابط
  const withToken = (u: string) => (u.startsWith(SERVER_URL) && userData?.token ? `${u}${u.includes('?') ? '&' : '?'}token=${encodeURIComponent(userData.token)}` : u);


  // تنزيل الكتاب كملف مع تسجيل العملية باسم الطالب (بعد فحص الصلاحية: غير متاح / كتاب مقابل كتاب)

  // اختيار صورة اختيارية ترافق طلب المشاركة في النشاط
  const pickPartImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [4, 3], quality: 0.8 });
      if (!result.canceled && result.assets && result.assets.length > 0) setPartImage(result.assets[0]);
    } catch (e) { Alert.alert('خطأ', 'تعذر اختيار الصورة'); }
  };

  const submitParticipation = async () => {
    if (!partActivity) return;
    if (!partTalent.trim()) { Alert.alert('تنبيه', 'اكتب موهبتك أو مشاركتك'); return; }
    setPartBusy(true);
    try {
      const partImageUrl = partImage ? await uploadFileToServer(partImage) : '';
      const res = await fetch(`${API_BASE_URL}/activities/${partActivity.id}/participate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader(userData) },
        body: JSON.stringify({ talent: partTalent.trim(), participation: partText.trim(), image_url: partImageUrl }),
      });
      const data = await res.json().catch(() => ({}));
      Alert.alert(res.ok ? 'تم ✅' : 'تنبيه', data.message || data.error || '');
      if (res.ok) { setPartActivity(null); setPartTalent(''); setPartText(''); setPartImage(null); }
    } catch (e: any) { Alert.alert('خطأ', e?.message || 'تعذر الاتصال بالخادم'); }
    finally { setPartBusy(false); }
  };

  const fmtDateTime = (d: any) => {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '';
    return `${dt.toLocaleDateString('ar-LY')}  ${dt.toLocaleTimeString('ar-LY')}`;
  };

  const q = searchQuery.trim().toLowerCase();
  const GRID_GAP = 12;
  const contentW = Math.min(width - 32, 1500);
  const centerW = isWide ? contentW - 250 - 240 - 30 : contentW;
  const innerW = centerW - 34; // padding + border of the books card
  const cols = innerW >= 960 ? 5 : innerW >= 740 ? 4 : innerW >= 520 ? 3 : 2;
  const cardW = Math.floor((innerW - GRID_GAP * (cols - 1)) / cols);
  const coverH = Math.round(cardW * 1.4);
  const cq = catSearch.trim().toLowerCase();
  const filteredBooks = books.filter(b => (!favOnly || prefs.favs.includes(Number(b.id))) && (selCat == null || Number(b.category_id) === selCat) && (!cq || String(b.Title || '').toLowerCase().includes(cq) || String(b.Author || '').toLowerCase().includes(cq)) && (!q || String(b.Title || '').toLowerCase().includes(q) || String(b.Author || '').toLowerCase().includes(q) || String(b.Department || '').toLowerCase().includes(q) || String(b.ISBN || '').includes(q)));
  const filteredProjects = projects.filter(p => !q || String(p.Title || '').toLowerCase().includes(q) || String(p.Students || '').toLowerCase().includes(q) || String(p.Department || '').toLowerCase().includes(q));
  const filteredActivities = (activities || []).filter(a => !q || String(a.Title || '').toLowerCase().includes(q) || String(a.Description || '').toLowerCase().includes(q));

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <Shell logo={require('../../assets/images/مكتبة .png')} roleLabel="بوابة الخدمات الطلابية" user={userData}
        menu={[
          { key: 'home', label: 'الرئيسية' },
          { key: 'الكتب الورقية', label: 'فهرس الكتب الورقية' },
          { key: 'categories', label: 'أقسام المكتبة' },
          { key: 'projects', label: 'مشاريع التخرج' },
          { key: 'submissions', label: 'إضافة كتاب أو مشروع' },
          { key: 'الإعارات', label: 'استعاراتي وحجوزاتي' },
          { key: 'activities', label: 'أنشطة المكتبة' },
          { key: 'الإشعارات', label: 'الإشعارات والتنبيهات', badge: unread },
          { key: 'profile', label: 'الملف الشخصي والإعدادات' },
        ]}
        active={section} onSelect={(k) => { setCategory(''); setSection(k); }} unread={unread} onBell={() => setSection('الإشعارات')}
        profile={(
          <View style={{ padding: 12, borderRadius: 14, backgroundColor: '#FBF4E2', borderWidth: 1, borderColor: '#EFE3C4', gap: 8 }}>
            <Text style={{ fontSize: 16, color: '#382D20', textAlign: 'right' }}>الطالب: {userData?.name}</Text>
            <Text style={{ fontSize: 14, color: '#6B7280', textAlign: 'right' }}>{userData?.email}</Text>
            <TouchableOpacity onPress={() => { setQrModal(true); loadStudentQr(); }} style={{ padding: 10, borderRadius: 10, backgroundColor: '#E9D5A3' }}>
              <Text style={{ fontSize: 16, color: '#6E5120', textAlign: 'center' }}>عرض كود QR الخاص بي</Text>
            </TouchableOpacity>
          </View>
        )}
        account={[
          { label: 'الملف الشخصي والإعدادات', onPress: () => setSection('profile') },
          { label: 'بطاقتي ورمز QR', onPress: () => { setQrModal(true); loadStudentQr(); } },
          { label: 'تغيير الصورة الشخصية', onPress: () => pickImageFile(true) },
          { label: 'تغيير كلمة المرور', onPress: () => setPassModal(true) },
        ]}
        onLogout={async () => { await AsyncStorage.removeItem('userData'); router.replace('/index'); }}>
        {section === 'home' ? <StudentHome go={(k: string) => { setCategory(''); setSection(k); }} />
          : section === 'categories' ? <CategoriesPage staff={false} onOpen={(name) => { setCategory(name); setSection('الكتب الورقية'); }} />
          : section === 'projects' ? <ProjectsPage staff={false} />
          : section === 'submissions' ? <SubmissionsPage staff={false} />
          : section === 'profile' ? <ProfilePage />
          : section === 'activities' ? <ActivitiesPage />
          : <LibraryScreen key={section + category} section={section} initialCategory={category || undefined} />}
      </Shell>
      <BarcodeSearch api={API_BASE_URL} visible={scanVisible} onClose={() => setScanVisible(false)} onFound={(b) => { setFavOnly(false); setSearchQuery(String(b.Title || '')); }} />


      {/* نافذة تغيير كلمة المرور والخصوصية */}
      <Modal visible={passModal} transparent animationType="fade" onRequestClose={() => setPassModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 400 }]}>
            <TouchableOpacity style={{ alignSelf: 'flex-end' }} onPress={() => setPassModal(false)}>
              <Text style={{ fontWeight: 'bold', color: C.dark }}>إغلاق ✕</Text>
            </TouchableOpacity>

            <Text style={styles.modalTitle}>🔑 تغيير كلمة المرور والخصوصية</Text>
            {resetStep === 1 ? (
              <>
                <Text style={{ fontSize: 14, color: C.muted, textAlign: 'right', marginBottom: 10 }}>
                  سيتم إرسال كود التحقق (4 أرقام) إلى بريدك الإلكتروني المسجل: {userData?.email || 'student@zentan.edu.ly'}
                </Text>
                <TouchableOpacity style={styles.uploadBtn} onPress={() => {
                  Alert.alert('تم الإرسال ✉️', 'تم إرسال كود التحقق بنجاح (رمز التجربة: 1234)');
                  setResetStep(2);
                }}>
                  <Text style={styles.uploadBtnText}>إرسال كود التحقق 📨</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TranslatedTextInput style={styles.input} placeholder="أدخل كود التحقق (1234)" value={verificationCode} onChangeText={setVerificationCode} keyboardType="numeric" placeholderTextColor="#A69B88" />
                <TranslatedTextInput style={[styles.input, { marginTop: 6 }]} placeholder="كلمة المرور الجديدة" secureTextEntry value={newPassword} onChangeText={setNewPassword} placeholderTextColor="#A69B88" />
                <TouchableOpacity style={styles.uploadBtn} onPress={() => {
                  if (verificationCode !== '1234') { Alert.alert('خطأ', 'كود التحقق غير صحيح (جرب 1234)'); return; }
                  Alert.alert('نجح التحديث ✅', 'تم تغيير كلمة المرور بنجاح.');
                  setPassModal(false); setResetStep(1); setVerificationCode(''); setNewPassword('');
                }}>
                  <Text style={styles.uploadBtnText}>تحديث كلمة المرور ✅</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* نافذة عرض بطاقة QR للطالب مع الصورة الشخصية */}
      <Modal visible={qrModal} transparent animationType="fade" onRequestClose={() => setQrModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 350, alignItems: 'center' }]}>
            <TouchableOpacity style={{ alignSelf: 'flex-end' }} onPress={() => setQrModal(false)}>
              <Text style={{ fontWeight: 'bold', color: C.dark }}>إغلاق ✕</Text>
            </TouchableOpacity>

            <ScrollView style={{ flexShrink: 1, minHeight: 0, width: '100%' }} showsVerticalScrollIndicator>
              {qrLoading ? <ActivityIndicator size="large" color={C.primary} style={{ marginVertical: 30 }} /> : (
                <MemberCard member={{ id: userData?.id, name: userData?.name || 'طالب جامعة الزنتان', email: userData?.email, role: 'Student', qr: studentQr || '', avatar_url: studentAvatar }} />
              )}
            </ScrollView>
            {!qrLoading && !studentQr ? <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8 }}>تعذر تحميل رمز QR. أغلق البطاقة وحاول مرة أخرى.</Text> : null}

            <TouchableOpacity style={[styles.uploadBtn, { width: '100%', marginTop: 15 }]} onPress={() => setQrModal(false)}>
              <Text style={styles.uploadBtnText}>إغلاق البطاقة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>


      {/* نافذة طلب المشاركة في نشاط/مسابقة */}
      <Modal visible={partActivity !== null} transparent animationType="fade" onRequestClose={() => setPartActivity(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 420 }]}>
            <TouchableOpacity style={{ alignSelf: 'flex-end' }} onPress={() => setPartActivity(null)}><Text style={{ fontWeight: 'bold', color: C.dark }}>إغلاق ✕</Text></TouchableOpacity>
            <Text style={styles.modalTitle}>✋ المشاركة في: {partActivity?.Title}</Text>
            <TranslatedTextInput style={styles.input} placeholder="موهبتك أو نوع مشاركتك *" value={partTalent} onChangeText={setPartTalent} placeholderTextColor="#A69B88" />
            <TranslatedTextInput style={[styles.input, { height: 90, textAlignVertical: 'top' }]} multiline placeholder="تفاصيل عن مشاركتك (اختياري)" value={partText} onChangeText={setPartText} placeholderTextColor="#A69B88" />
            <TouchableOpacity style={[styles.filePickerBox, { borderColor: C.gold }]} onPress={pickPartImage}>
              <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.primary }}>
                {partImage ? '🖼️ تم اختيار الصورة (اضغط لتغييرها)' : '🖼️ إرفاق صورة مع مشاركتك (اختياري)'}
              </Text>
            </TouchableOpacity>
            {partImage ? <Image source={{ uri: partImage.uri }} style={{ width: '100%', height: 140, borderRadius: 12, marginBottom: 6 }} resizeMode="cover" /> : null}
            {partImage ? <TouchableOpacity onPress={() => setPartImage(null)} style={{ alignSelf: 'flex-end', marginBottom: 6 }}><Text style={{ color: C.red, fontWeight: 'bold' }}>✕ إزالة الصورة</Text></TouchableOpacity> : null}
            <TouchableOpacity style={[styles.uploadBtn, partBusy && { opacity: 0.6 }]} disabled={partBusy} onPress={submitParticipation}>
              <Text style={styles.uploadBtnText}>{partBusy ? 'جاري الإرسال...' : 'إرسال الطلب 🚀'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  scrollContainer: { padding: 16, alignItems: 'center' },
  
  topNavbar: {
    width: '100%', maxWidth: 1500, backgroundColor: C.card, borderRadius: 20,
    paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row-reverse',
    justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: C.border, marginBottom: 15, shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2
  },
  logoGroup: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  logoImg: { width: 45, height: 45, borderRadius: 22.5, borderWidth: 1, borderColor: C.gold },
  libTitleText: { fontSize: 16, fontWeight: 'bold', color: C.dark, textAlign: 'right' },
  libSubTitleText: { fontSize: 11, color: C.muted, fontWeight: 'bold', textAlign: 'right' },
  
  searchContainer: {
    flex: 1, maxWidth: 350, backgroundColor: C.soft, borderRadius: 20,
    flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 6,
    borderWidth: 1, borderColor: C.border, marginHorizontal: 15
  },
  searchInput: { flex: 1, textAlign: 'right', fontSize: 14, color: C.dark },
  
  langBtn: { backgroundColor: C.soft, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: C.border },
  langBtnTxt: { fontSize: 13, fontWeight: 'bold', color: C.dark },

  topNavbarMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingHorizontal: 14 },
  searchContainerMobile: { maxWidth: '100%', width: '100%', flex: 0, marginHorizontal: 0 },
  mainLayoutMobile: { flexDirection: 'column', alignItems: 'stretch' },
  fullWidthMobile: { width: '100%', flex: 0 },
  mainLayout: { width: '100%', maxWidth: 1500, flexDirection: 'row-reverse', gap: 15, alignItems: 'flex-start' },

  sidebarCard: {
    width: 250, backgroundColor: C.card, borderRadius: 20, padding: 16,
    borderWidth: 1, borderColor: C.border, alignItems: 'center', shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2
  },
  sectionHeadTitle: { fontSize: 16, fontWeight: 'bold', color: C.dark, marginBottom: 10, textAlign: 'right', width: '100%' },
  avatarContainer: { alignItems: 'center', marginBottom: 10 },
  avatarCircle: { width: 70, height: 70, borderRadius: 35, backgroundColor: C.soft, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  avatarCircleImg: { width: 70, height: 70, borderRadius: 35, borderWidth: 2, borderColor: C.gold },
  studentName: { fontSize: 15, fontWeight: 'bold', color: C.dark, textAlign: 'center', marginTop: 4 },
  studentInfo: { fontSize: 12, color: C.muted, marginTop: 2, textAlign: 'center' },
  
  qrBtnStyle: { backgroundColor: '#F1E5CC', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, marginVertical: 6, width: '100%', alignItems: 'center' , borderWidth: 1, borderColor: '#D6B76D' },
  verifiedBadgeRow: { backgroundColor: C.green + '15', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 10, marginVertical: 4, width: '100%', alignItems: 'center' },
  sideLinkRow: { paddingVertical: 6, width: '100%', alignItems: 'center' },
  sideLinkTxt: { fontSize: 13, color: C.primary, fontWeight: 'bold' },
  menuDivider: { width: '100%', height: 1, backgroundColor: C.border, marginVertical: 10 },
  menuItemRow: { flexDirection: 'row-reverse', alignItems: 'center', width: '100%', paddingVertical: 8, gap: 10 },
  menuIcon: { width: 24, alignItems: 'center' as const },
  menuTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark },
  logoutBtn: { width: '100%', marginTop: 15, paddingVertical: 8, backgroundColor: C.soft, borderRadius: 10 },

  centerContentArea: { flex: 1, gap: 15 },
  actionsTopRow: { flexDirection: 'row-reverse', gap: 12 },
  actionCardOn: { backgroundColor: '#F1E5CC', borderColor: C.primary, borderWidth: 2 },
  creditsBanner: { backgroundColor: '#F1E5CC', borderColor: C.gold, borderWidth: 1, borderRadius: 14, padding: 12 },
  actionCardBox: {
    flex: 1, backgroundColor: C.card, borderRadius: 16, padding: 16,
    alignItems: 'center', borderWidth: 1, borderColor: C.border
  },
  actionIconBox: { width: 45, height: 45, borderRadius: 22.5, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  actionCardTitle: { fontSize: 15, fontWeight: 'bold', color: C.dark, textAlign: 'center' },
  actionCardSub: { fontSize: 12, color: C.muted, marginTop: 3, textAlign: 'center' },

  booksSectionCard: { backgroundColor: C.card, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: C.border, shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  subHeaderRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  subHeaderTitle: { fontSize: 17, fontWeight: 'bold', color: C.dark },
  booksGridContainer: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' },
  
  bookItemCard: {
    width: '48%', backgroundColor: C.soft, borderRadius: 18, padding: 13,
    borderWidth: 1, borderColor: C.border, alignItems: 'center', shadowColor: '#8A7658', shadowOpacity: 0.05, shadowRadius: 9, shadowOffset: { width: 0, height: 3 }, elevation: 1
  },
  bookCoverMock: { width: '100%', height: 100, backgroundColor: '#EBE1CF', borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8, padding: 6 },
  bookCoverImg: { width: '100%', height: 110, borderRadius: 10, marginBottom: 8 },
  bookCoverTitle: { fontSize: 12, fontWeight: 'bold', color: C.dark, textAlign: 'center', marginTop: 4 },
  bookTitleTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark, textAlign: 'center' },
  bookAuthorTxt: { fontSize: 12, color: C.muted, textAlign: 'center', marginBottom: 8 },
  bookCardButtonsRow: { flexDirection: 'row-reverse', gap: 6, width: '100%' },
  readNowBtn: { flex: 1, backgroundColor: '#F1E5CC', paddingVertical: 6, borderRadius: 8, alignItems: 'center' , borderWidth: 1, borderColor: '#D6B76D' },
  downloadBtn: { width: '100%', backgroundColor: '#F1E5CC', paddingVertical: 6, borderRadius: 8, alignItems: 'center', marginTop: 6 , borderWidth: 1, borderColor: '#D6B76D' },
  btnWhiteTxt: { color: '#6B4E1E', fontSize: 13, fontWeight: 'bold' },
  btnGoldTxt: { color: C.primary, fontSize: 13, fontWeight: 'bold' },
  availBadge: { fontSize: 12, fontWeight: 'bold', textAlign: 'center', marginBottom: 6 },

  rightSidebarArea: { width: 240, gap: 15 },
  infoWidgetCard: { backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border },
  widgetTitle: { fontSize: 15, fontWeight: 'bold', color: C.dark, marginBottom: 10, textAlign: 'right' },
  libraryImageBanner: { marginBottom: 10 },
  infoRowDetails: { flexDirection: 'row-reverse', justifyContent: 'space-between', marginTop: 6 },
  infoTextKey: { fontSize: 13, color: C.muted, fontWeight: 'bold' },
  infoTextVal: { fontSize: 13, color: C.dark, fontWeight: 'bold' },

  timelineItem: { borderRightWidth: 2, borderRightColor: C.gold, paddingRight: 10, marginBottom: 10 },
  timelineDate: { fontSize: 12, color: C.gold, fontWeight: 'bold' },
  timelineTitle: { fontSize: 13, color: C.dark, fontWeight: 'bold', marginTop: 2 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { width: '100%', maxWidth: 480, backgroundColor: C.card, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: C.border },
  modalTitle: { fontSize: 17, fontWeight: 'bold', color: C.dark, marginBottom: 12, textAlign: 'right' },
  itemRow: { backgroundColor: C.soft, padding: 12, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: C.border },
  input: { backgroundColor: C.soft, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 10, textAlign: 'right', marginBottom: 8, color: C.dark, fontSize: 15 },
  
  chipTab: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: C.soft, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
  chipTabTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark },
  deptChip: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: C.soft, borderWidth: 1, borderColor: C.border },
  deptChipTxt: { fontSize: 13, fontWeight: 'bold', color: C.dark },

  filePickerBox: { backgroundColor: C.soft, borderWidth: 1.5, borderColor: C.border, borderStyle: 'dashed', borderRadius: 10, padding: 12, alignItems: 'center', marginVertical: 6 },
  uploadBtn: { backgroundColor: '#F1E5CC', padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 10 , borderWidth: 1, borderColor: '#D6B76D' },
  uploadBtnText: { color: '#6B4E1E', fontWeight: 'bold', fontSize: 15 },

  qrCardContainer: { backgroundColor: C.soft, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: C.border, width: '100%', alignItems: 'center', marginVertical: 6 },
  qrAvatarBox: { width: 55, height: 55, borderRadius: 27.5, backgroundColor: '#FFF', borderWidth: 1, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  qrGraphicBox: { padding: 10, backgroundColor: '#FFF', borderRadius: 8, marginTop: 10, alignItems: 'center', borderWidth: 1, borderColor: C.border, width: '100%' },
  qrRoleBadge: { backgroundColor: C.primary + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 10 }
});