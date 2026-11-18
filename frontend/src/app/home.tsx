import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { StyleSheet, Text as RNText, View, TextInput, ScrollView, TouchableOpacity, SafeAreaView, Modal, Alert as RNAlert, Share, Linking, Image, Platform, useWindowDimensions, ActivityIndicator, Pressable } from 'react-native';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import Constants from 'expo-constants';
import { CameraView, Camera } from 'expo-camera';


// ترجمة واجهات النظام محلياً دون الحاجة إلى اتصال بخدمة ترجمة خارجية.
let ACTIVE_LANGUAGE: 'ar' | 'en' = 'ar';
const UI_TRANSLATIONS: Record<string, string> = {
  'الملف الشخصي':'Profile','تغيير الصورة الشخصية 📷':'Change profile photo 📷','طالب جامعة الزنتان':'University of Zintan Student',
  'رقم القيد:':'Student ID:','بحث بمسح الباركود':'Scan barcode','عرض كود الـ QR الخاص بي 📱':'Show my QR code 📱',
  'حساب طالب موثق ✔':'Verified student account ✔','تغيير كلمة المرور والخصوصية':'Change password & privacy',
  'تصفح جميع الكتب':'Browse all books','مشاريع التخرج':'Graduation projects','عرض كل الكتب':'Show all books','مفضلتي':'My favorites',
  'تنزيلاتي':'My downloads','حجوزاتي واستعاراتي':'My reservations & loans','أنشطة الكلية والمكتبة':'Faculty & library activities',
  'ابحث عن كتاب، مؤلف، مشروع، أو نشاط...':'Search for a book, author, project, or activity...',
  'ابحث عن كتاب، مشروع، نشاط...':'Search for a book, project, or activity...',
  'مكتبة كلية العلوم - جامعة الزنتان':'Faculty of Science Library - University of Zintan',
  'مكتبة كلية العلوم':'Faculty of Science Library','الأقسام':'Departments','الأقسام العلمية':'Academic Departments',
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
  'كن أول من يقيّم الكتاب':'Be the first to rate this book','الأكثر تنزيلاً':'Most Downloaded','الباركود':'Barcode',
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
  'اكتب موهبتك أو مشاركتك':'Enter your talent or participation','تم ✅':'Done ✅','سجّل الدخول كطالب لتتمكن من الحجز.':'Sign in as a student to reserve.',
  'حجز كتاب 📚':'Book Reservation 📚','تعذر حجز الكتاب':'Could not reserve the book','محجوز بانتظار الاستلام':'Reserved - Awaiting Pickup',
  'مستعار':'Borrowed','تم الإرجاع':'Returned','ملغي':'Cancelled','القسم':'Department','الكتب العلمية والمراجع المتاحة':'Available Scientific Books & References',
  'عام':'General','🟢 متوفر للاستعارة (نسخة ورقية)':'🟢 Available for loan (physical copy)','عنوان الكتاب أو المشروع *':'Book or Project Title *',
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
};
function translateText(value: any): any {
  if (typeof value !== 'string' || ACTIVE_LANGUAGE !== 'en') return value;
  if (UI_TRANSLATIONS[value]) return UI_TRANSLATIONS[value];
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
  const { children, ...rest } = props;
  return <RNText {...rest}>{translateNode(children)}</RNText>;
}
function TranslatedTextInput(props: any) {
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
const getServerHost = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.hostname || '127.0.0.1';
  }
  const c = Constants as any;
  const hostValue = c.expoConfig?.hostUri || c.expoConfig?.debuggerHost ||
    c.manifest?.debuggerHost || c.manifest2?.extra?.expoClient?.hostUri || '';
  return String(hostValue).split(':')[0] || '127.0.0.1';
};
const HOST = getServerHost();
const API_BASE_URL = `http://${HOST}:5000/api`;
const SERVER_URL = `http://${HOST}:5000`;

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

const C = {
  bg: '#FBF4E2', card: '#FFFFFF', border: '#E8D5A6', soft: '#FFF9EA',
  primary: '#B8893A', dark: '#5A4824', muted: '#8A7A55',
  green: '#A9822F', red: '#C0392B', gold: '#D4AF37', blue: '#B8893A',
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

const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const MAX_VERSION = 10;

function utf8Bytes(text: string): number[] {
  const enc = unescape(encodeURIComponent(text));
  const out: number[] = [];
  for (let i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
  return out;
}

function rawModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

const dataCodewords = (ver: number) =>
  Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivisor(degree: number): number[] {
  const result: number[] = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const result: number[] = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((c, i) => { result[i] ^= gfMul(c, factor); });
  }
  return result;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

function makeQrMatrix(text: string): boolean[][] {
  const bytes = utf8Bytes(text);

  // اختيار أصغر إصدار يتسع للبيانات
  let ver = 1;
  for (; ver <= MAX_VERSION; ver++) {
    const cc = ver < 10 ? 8 : 16;
    if (4 + cc + bytes.length * 8 <= dataCodewords(ver) * 8) break;
  }
  if (ver > MAX_VERSION) throw new Error('QR data too long');

  // تجميع البتات
  const bits: number[] = [];
  const push = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(0x4, 4);
  push(bytes.length, ver < 10 ? 8 : 16);
  bytes.forEach((b) => push(b, 8));
  const capBits = dataCodewords(ver) * 8;
  push(0, Math.min(4, capBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }

  // ECC + interleave
  const nb = NUM_BLOCKS[ver];
  const eccLen = ECC_PER_BLOCK[ver];
  const rawCw = Math.floor(rawModules(ver) / 8);
  const shortBlocks = nb - (rawCw % nb);
  const shortLen = Math.floor(rawCw / nb);
  const div = rsDivisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < shortBlocks ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < shortBlocks) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const codewords: number[] = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((blk, j) => {
      if (i !== shortLen - eccLen || j >= shortBlocks) codewords.push(blk[i]);
    });
  }

  // رسم الأنماط الثابتة
  const size = ver * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFn: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFn = (x: number, y: number, dark: boolean) => { modules[y][x] = dark; isFn[y][x] = true; };

  for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      const xx = cx + dx, yy = cy + dy;
      if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, dist !== 2 && dist !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);

  if (ver > 1) {
    const n = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const pos = [6];
    for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        setFn(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }

  const drawFormat = (mask: number) => {
    const d = (0 << 3) | mask; // مستوى M = 0
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits15 = ((d << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFn(8, i, bit(bits15, i));
    setFn(8, 7, bit(bits15, 6)); setFn(8, 8, bit(bits15, 7)); setFn(7, 8, bit(bits15, 8));
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(bits15, i));
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(bits15, i));
    for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(bits15, i));
    setFn(8, size - 8, true);
  };
  drawFormat(0);

  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vb = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3), b = Math.floor(i / 3);
      setFn(a, b, bit(vb, i)); setFn(b, a, bit(vb, i));
    }
  }

  // وضع البيانات بنمط الزجزاج
  let idx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFn[y][x] && idx < codewords.length * 8) {
          modules[y][x] = bit(codewords[idx >>> 3], 7 - (idx & 7));
          idx++;
        }
      }
    }
  }

  const applyMask = (mask: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let inv: boolean;
      switch (mask) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
        case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      }
      if (inv && !isFn[y][x]) modules[y][x] = !modules[y][x];
    }
  };

  // اختيار أفضل قناع (قاعدتا الأشرطة المتتالية والكتل 2×2)
  const penalty = () => {
    let p = 0;
    for (let a = 0; a < size; a++) {
      for (const horiz of [true, false]) {
        let run = 1;
        for (let b = 1; b < size; b++) {
          const cur = horiz ? modules[a][b] : modules[b][a];
          const prev = horiz ? modules[a][b - 1] : modules[b - 1][a];
          if (cur === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
      }
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x];
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) p += 3;
    }
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m); drawFormat(m);
    const p = penalty();
    if (p < bestP) { bestP = p; best = m; }
    applyMask(m);
  }
  applyMask(best); drawFormat(best);
  return modules;
}

type QRProps = { value: string; size?: number; color?: string; background?: string; quiet?: number };

/** يرسم الـ QR بمكوّنات View (صفوف مدمجة لتقليل عدد العناصر). */
function QRCode({ value, size = 200, color = '#A67C2E', background = '#FFFFFF', quiet = 2 }: QRProps) {
  const matrix = useMemo(() => {
    try { return makeQrMatrix(value || ' '); } catch (e) { return null; }
  }, [value]);

  if (!matrix) return <View style={{ width: size, height: size, backgroundColor: background }} />;

  const n = matrix.length;
  const total = n + quiet * 2;
  const cell = Math.max(1, Math.floor(size / total));
  const px = cell * total;

  const runs: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (matrix[y][x]) {
        let w = 1;
        while (x + w < n && matrix[y][x + w]) w++;
        runs.push({ x, y, w });
        x += w;
      } else x++;
    }
  }

  return (
    <View style={{ width: px, height: px, backgroundColor: background }} accessibilityLabel="QR code">
      {runs.map((r, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: (r.x + quiet) * cell, top: (r.y + quiet) * cell, width: r.w * cell, height: cell, backgroundColor: color }}
        />
      ))}
    </View>
  );
}


// ======================= تقييم + مفضلة + إشعارات + الأكثر تنزيلاً + الباركود =======================
const T = {
  bg: '#FBF4E2', bgSoft: '#FFF9EA', card: '#FFFFFF', border: '#E8D5A6', gold: '#B8893A', goldDark: '#8A6A2A',
  goldLight: '#D4AF37', beigeBtn: '#FFF3D1', text: '#5A4824', muted: '#9A8860', danger: '#C0392B',
};

/**
 * ميزات الطالب: تقييم الكتب + المفضلة + الإشعارات + الأكثر تنزيلاً + البحث بمسح الباركود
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
            <Text style={[ex.star, { color: n <= my ? T.goldLight : '#D9CBA5' }]}>{n <= my ? '★' : '☆'}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => prefs.toggleFav(id)} hitSlop={6} style={{ marginStart: 8 }}>
          <Text style={[ex.heart, { color: isFav ? '#C0392B' : '#B9A87C' }]}>{isFav ? '♥' : '♡'}</Text>
        </Pressable>
      </View>
      <Text style={ex.avg}>{count > 0 ? `⭐ ${avg.toFixed(1)} (${count} تقييم)` : 'كن أول من يقيّم الكتاب'}</Text>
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
        <Text style={{ fontSize: 22 }}>🔔</Text>
        {unread > 0 ? <View style={ex.dot}><Text style={ex.dotTxt}>{unread > 9 ? '9+' : unread}</Text></View> : null}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={ex.overlay} onPress={() => setOpen(false)}>
          <Pressable style={ex.sheet} onPress={() => {}}>
            <Text style={ex.title}>🔔 الإشعارات</Text>
            {loading ? <ActivityIndicator color={T.gold} /> : items.length === 0 ? (
              <Text style={ex.empty}>لا توجد إشعارات حالياً.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 380 }}>
                {items.map((n) => (
                  <View key={n.id} style={[ex.note, !n.IsRead && { backgroundColor: '#FFF3D1', borderColor: T.gold }]}>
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

/* ---------- قسم "الأكثر تنزيلاً" ---------- */
export function TopBooksSection({ api, resolveUrl, onOpen }: { api: string; resolveUrl: (u: string) => string; onOpen?: (b: any) => void }) {
  const [list, setList] = useState<any[]>([]);
  useEffect(() => {
    fetch(`${api}/stats/top-books?limit=8`).then((r) => (r.ok ? r.json() : [])).then((j) => setList(Array.isArray(j) ? j : [])).catch(() => {});
  }, [api]);
  if (list.length === 0) return null;
  return (
    <View style={ex.section}>
      <Text style={ex.secTitle}>🏆 الأكثر تنزيلاً</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, flexDirection: 'row-reverse', paddingVertical: 6 }}>
        {list.map((b, i) => (
          <Pressable key={b.id} onPress={() => onOpen && onOpen(b)} style={ex.topCard}>
            <View style={ex.rank}><Text style={ex.rankTxt}>{i + 1}</Text></View>
            {b.image_url ? <Image source={{ uri: resolveUrl(b.image_url) }} style={ex.cover} /> : <View style={[ex.cover, ex.coverMock]}><Text style={{ fontSize: 30 }}>📘</Text></View>}
            <Text style={ex.topTitle} numberOfLines={2}>{b.Title}</Text>
            <Text style={ex.topMeta}>⬇️ {b.DownloadsCount}{b.ratings_count ? `  ·  ⭐ ${Number(b.avg_rating).toFixed(1)}` : ''}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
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
  closeBtn: { backgroundColor: T.gold, borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: T.goldLight },
  closeTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  section: { backgroundColor: T.card, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: T.border, marginBottom: 14 },
  secTitle: { fontSize: 18, fontWeight: '900', color: T.goldDark, textAlign: 'right', marginBottom: 8 },
  topCard: { width: 150, backgroundColor: T.bgSoft, borderRadius: 18, padding: 10, borderWidth: 1, borderColor: T.border, alignItems: 'center' },
  rank: { position: 'absolute', top: 6, start: 6, zIndex: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: T.gold, alignItems: 'center', justifyContent: 'center' },
  rankTxt: { color: '#fff', fontWeight: '900', fontSize: 13 },
  cover: { width: '100%', height: 110, borderRadius: 12, backgroundColor: T.bg },
  coverMock: { alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 14, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginTop: 8 },
  topMeta: { fontSize: 12, color: T.muted, fontWeight: 'bold', marginTop: 4 },
});

/* ======================= واجهة الكتب الجديدة: بطاقة كتاب + تفاصيل + الأقسام ======================= */
const nb = StyleSheet.create({
  nCard: { backgroundColor: '#FFFDF5', borderRadius: 14, paddingHorizontal: 5, paddingTop: 6, paddingBottom: 8, borderWidth: 1, borderColor: T.border, alignItems: 'center',
    shadowColor: '#8A6420', shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  nStars: { width: '100%', alignItems: 'flex-end', marginBottom: 4, paddingHorizontal: 3 },
  nStarsTxt: { fontSize: 12, color: T.goldLight, fontWeight: 'bold' },
  nFrame: { width: '100%', backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: T.border, padding: 2, overflow: 'visible' },
  nCover: { width: '100%', height: 190, borderRadius: 6 },
  dlDot: { position: 'absolute', bottom: -10, alignSelf: 'center', backgroundColor: '#FFF3D1', borderColor: T.gold, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 12 },
  dlDotTxt: { color: T.goldDark, fontSize: 11, fontWeight: '900' },
  nTitle: { fontSize: 14, color: T.text, textAlign: 'center', marginTop: 16, minHeight: 36, fontWeight: '700', paddingHorizontal: 3 },
  nDate: { fontSize: 10, color: T.goldDark, textAlign: 'center', fontWeight: '800', marginTop: 3 },
  nAuthor: { fontSize: 12, color: T.gold, fontWeight: 'bold', marginTop: 4, textAlign: 'center' },
  pageBar: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, backgroundColor: T.card, borderBottomWidth: 1, borderBottomColor: T.border },
  pageBarTitle: { fontSize: 17, fontWeight: '900', color: T.goldDark, flex: 1, textAlign: 'right', marginRight: 10 },
  backBtn: { backgroundColor: '#FFF3D1', borderColor: T.gold, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 7 },
  backTxt: { color: T.goldDark, fontWeight: '900' },
  pageCard: { width: '100%', maxWidth: 820, backgroundColor: '#FFFDF5', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: T.border },
  qrWrap: { marginTop: 22, backgroundColor: '#fff', padding: 6, borderRadius: 10, borderWidth: 1, borderColor: T.border },
  detailColon: { fontSize: 14, color: T.muted, marginHorizontal: 6 },
  actionsRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  aBtnGold: { backgroundColor: T.gold, borderColor: T.goldLight, borderWidth: 1, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  aBtnGoldTxt: { color: '#fff', fontWeight: '900', fontSize: 14 },
  aBtn: { backgroundColor: '#FFF3D1', borderColor: T.gold, borderWidth: 1, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  aBtnTxt: { color: T.goldDark, fontWeight: '900', fontSize: 14 },
  card: { width: '48%', backgroundColor: '#FFFDF5', borderRadius: 18, padding: 10, borderWidth: 1, borderColor: T.border, alignItems: 'center',
    shadowColor: '#8A6420', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  cover: { width: '100%', height: 170, borderRadius: 12, backgroundColor: T.bg },
  coverMock: { width: '100%', height: 170, borderRadius: 12, backgroundColor: '#EFE2BF', alignItems: 'center', justifyContent: 'center', padding: 8 },
  ribbon: { position: 'absolute', top: 10, left: -6, backgroundColor: '#B45A48', paddingHorizontal: 12, paddingVertical: 3, borderTopRightRadius: 6, borderBottomRightRadius: 6, elevation: 3 },
  ribbonTxt: { color: '#fff', fontSize: 12, fontWeight: '900' },
  sticker: { position: 'absolute', bottom: 8, right: 8, backgroundColor: '#FFF3D1', borderColor: T.gold, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  stickerTxt: { color: T.goldDark, fontSize: 11, fontWeight: '900' },
  title: { fontSize: 14, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginTop: 8, minHeight: 36 },
  meta: { fontSize: 12, color: T.muted, textAlign: 'center', marginTop: 2 },
  rate: { fontSize: 12, color: T.gold, fontWeight: 'bold', marginTop: 4 },
  note: { fontSize: 11, color: '#B45A48', textAlign: 'center', marginTop: 4, fontWeight: 'bold' },
  btnRow: { flexDirection: 'row-reverse', gap: 6, width: '100%', marginTop: 8 },
  btnGold: { flex: 1, backgroundColor: T.gold, borderRadius: 10, paddingVertical: 7, alignItems: 'center', borderWidth: 1, borderColor: T.goldLight },
  btnBeige: { flex: 1, backgroundColor: '#FFF3D1', borderRadius: 10, paddingVertical: 7, alignItems: 'center', borderWidth: 1, borderColor: T.gold },
  btnGoldTxt: { color: '#fff', fontWeight: '900', fontSize: 13 },
  btnBeigeTxt: { color: T.goldDark, fontWeight: '900', fontSize: 13 },
  dis: { opacity: 0.45 },
  tabsBar: { width: '100%', maxWidth: 1500, backgroundColor: '#FFFDF5', borderRadius: 16, borderWidth: 1, borderColor: T.border, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 15,
    shadowColor: '#8A6420', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  tabsRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 2 },
  tabChip: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 17, borderRadius: 22, backgroundColor: '#FFF3D1', borderWidth: 1, borderColor: T.border },
  tabChipOn: { backgroundColor: T.gold, borderColor: T.goldDark },
  tabChipTxt: { fontSize: 14, fontWeight: '800', color: T.goldDark, maxWidth: 150 },
  tabCount: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center' },
  tabCountTxt: { fontSize: 11, fontWeight: '900', color: T.muted },
  catCard: { width: 120, backgroundColor: '#FFFDF5', borderRadius: 16, borderWidth: 1, borderColor: T.border, padding: 8, alignItems: 'center' },
  catCardOn: { backgroundColor: T.gold, borderColor: T.goldLight },
  catImg: { width: 100, height: 70, borderRadius: 10, backgroundColor: '#EFE2BF' },
  catName: { fontSize: 13, fontWeight: '900', color: T.goldDark, textAlign: 'center', marginTop: 6, minHeight: 34 },
  catCount: { fontSize: 11, color: T.muted, fontWeight: 'bold' },
  searchBox: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: T.bgSoft, borderRadius: 14, borderWidth: 1, borderColor: T.border, paddingHorizontal: 12, marginTop: 10 },
  searchInput: { flex: 1, textAlign: 'right', paddingVertical: 9, fontSize: 14, color: T.text },
  detailBox: { width: '100%', maxWidth: 620, maxHeight: '92%', backgroundColor: '#FFFDF5', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: T.border },
  detailRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', paddingVertical: 6 },
  detailKey: { fontSize: 14, color: T.muted, fontWeight: 'bold', minWidth: 90, textAlign: 'right' },
  detailVal: { fontSize: 14, color: T.goldDark, fontWeight: 'bold', flex: 1, textAlign: 'right' },
  detailTitle: { fontSize: 20, fontWeight: '900', color: T.goldDark, textAlign: 'right' },
  unavailBanner: { backgroundColor: '#F7E3DE', borderColor: '#B45A48', borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 10 },
  simChip: { width: 96, alignItems: 'center' },
  simImg: { width: 80, height: 104, borderRadius: 8, backgroundColor: '#EFE2BF' },
});

function BookCard({ b, resolveUrl, onOpen, w, coverH }: any) {
  const unavailable = b.is_available === false || b.is_available === 0;
  const count = Number(b.ratings_count || 0);
  const avg = Number(b.avg_rating || 0);
  return (
    <Pressable onPress={() => onOpen(b)} style={({ pressed }: any) => [nb.nCard, { width: w || '48%' }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      <View style={nb.nStars}>
        <Text style={nb.nStarsTxt}>{count > 0 ? `(${count}) ${'★'.repeat(Math.round(avg))}${'☆'.repeat(5 - Math.round(avg))}` : '☆☆☆☆☆'}</Text>
      </View>
      <View style={nb.nFrame}>
        {b.image_url ? <Image source={{ uri: resolveUrl(b.image_url) }} style={[nb.nCover, { height: coverH || 190 }]} resizeMode="cover" /> : (
          <View style={[nb.nCover, { height: coverH || 190, backgroundColor: '#EFE2BF', alignItems: 'center', justifyContent: 'center', padding: 8 }]}>
            <Text style={{ fontSize: 34 }}>📘</Text>
            <Text style={{ fontSize: 12, fontWeight: 'bold', color: T.goldDark, textAlign: 'center', marginTop: 4 }} numberOfLines={3}>{b.Title}</Text>
          </View>
        )}
        {unavailable ? <View style={nb.ribbon}><Text style={nb.ribbonTxt}>غير متاح</Text></View> : null}
        <View style={nb.dlDot}><Text style={nb.dlDotTxt}>⬇ {b.DownloadsCount || 0}</Text></View>
      </View>
      <Text style={nb.nTitle} numberOfLines={2}>{b.Title}</Text>
      <Text style={nb.nAuthor} numberOfLines={1}>{b.Author || b.CategoryName || b.Department || ' '}</Text>
      <Text style={nb.nDate} numberOfLines={1}>📅 {b.PublicationDate || b.PublicationYear || 'تاريخ الإصدار غير محدد'}</Text>
    </Pressable>
  );
}

function BookDetailModal({ book, books, prefs, resolveUrl, onClose, onOpen, onRead, onDownload }: any) {
  if (!book) return null;
  const unavailable = book.is_available === false || book.is_available === 0;
  const canGet = !unavailable && !!book.pdf_url;
  const similar = books.filter((x: any) => x.id !== book.id && ((book.category_id && x.category_id === book.category_id) || (!book.category_id && x.Department && x.Department === book.Department))).slice(0, 8);
  const rows: [string, any][] = [
    ['مؤلف', book.Author], ['قسم', book.CategoryName], ['التخصص', book.Department],
    ['سنة النشر', book.PublicationYear], ['عدد التنزيلات', book.DownloadsCount], ['رقم ISBN', book.ISBN],
    ['الحالة', unavailable ? 'غير متاح حالياً' : 'متاح'],
  ];
  const share = async () => {
    const msg = `${book.Title}${book.Author ? ' - ' + book.Author : ''}\nمكتبة جامعة الزنتان`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && (navigator as any).clipboard) { await (navigator as any).clipboard.writeText(msg); window.alert('تم نسخ بيانات الكتاب'); }
      else await Share.share({ message: msg });
    } catch {}
  };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: T.bg }}>
        <View style={nb.pageBar}>
          <TouchableOpacity onPress={onClose} style={nb.backBtn}><Text style={nb.backTxt}>رجوع ↩</Text></TouchableOpacity>
          <Text style={nb.pageBarTitle} numberOfLines={1}>تفاصيل الكتاب</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
          <View style={nb.pageCard}>
            <View style={{ flexDirection: 'row-reverse', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <View style={{ alignItems: 'center', width: 170 }}>
                <View style={nb.nFrame}>
                  {book.image_url ? <Image source={{ uri: resolveUrl(book.image_url) }} style={[nb.nCover, { height: 230 }]} resizeMode="cover" /> :
                    <View style={[nb.nCover, { height: 230, backgroundColor: '#EFE2BF', alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontSize: 44 }}>📘</Text></View>}
                  {unavailable ? <View style={nb.ribbon}><Text style={nb.ribbonTxt}>غير متاح</Text></View> : null}
                </View>
                <View style={nb.qrWrap}><QRCode value={`ZNT-BOOK:${book.id}`} size={100} color="#8A6A2A" background="#FFFFFF" quiet={2} /></View>
              </View>
              <View style={{ flex: 1, minWidth: 230 }}>
                <Text style={nb.detailTitle}>{book.Title}</Text>
                <Text style={nb.meta}>📅 تاريخ الإصدار: {book.PublicationDate || book.PublicationYear || 'غير محدد'}</Text>
                <View style={{ marginTop: 6, alignItems: 'flex-end' }}><BookExtras book={book} prefs={prefs} /></View>
                {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
                  <View key={k} style={nb.detailRow}>
                    <Text style={nb.detailKey}>{k}</Text><Text style={nb.detailColon}>:</Text><Text style={[nb.detailVal, k === 'الحالة' && { color: unavailable ? '#B45A48' : T.gold }]}>{String(v)}</Text>
                  </View>
                ))}
              </View>
            </View>

            {unavailable ? (
              <View style={nb.unavailBanner}>
                <Text style={{ color: '#B45A48', fontWeight: '900', textAlign: 'right' }}>⛔ هذا الكتاب غير متاح حالياً</Text>
                {book.unavailable_note ? <Text style={{ color: T.text, textAlign: 'right', marginTop: 4 }}>{book.unavailable_note}</Text> : null}
              </View>
            ) : null}

            <View style={nb.actionsRow}>
              <Pressable disabled={!canGet} onPress={() => onRead(book)} style={[nb.aBtnGold, !canGet && nb.dis]}><Text style={nb.aBtnGoldTxt}>📖 قراءة</Text></Pressable>
              <Pressable disabled={!canGet} onPress={() => onDownload(book)} style={[nb.aBtn, !canGet && nb.dis]}><Text style={nb.aBtnTxt}>⬇ تحميل</Text></Pressable>
              <Pressable onPress={() => prefs.toggleFav(Number(book.id))} style={nb.aBtn}><Text style={nb.aBtnTxt}>{prefs.favs.includes(Number(book.id)) ? '♥ في المفضلة' : '♡ المفضلة'}</Text></Pressable>
              <Pressable onPress={share} style={nb.aBtn}><Text style={nb.aBtnTxt}>↗ شارك</Text></Pressable>
            </View>
          </View>

          {similar.length > 0 ? (
            <View style={[nb.pageCard, { marginTop: 14 }]}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: T.goldDark, textAlign: 'right', marginBottom: 10 }}>المزيد من الكتب مثل هذا الكتاب</Text>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 }}>
                {similar.map((x: any) => <BookCard key={x.id} b={x} resolveUrl={resolveUrl} onOpen={onOpen} w="31%" />)}
              </View>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function CategoriesSection({ categories, selected, onSelect, search, onSearch, total, resolveUrl }: any) {
  if (!categories || categories.length === 0) return null;
  const sel = categories.find((c: any) => c.id === selected);
  // ترتيب أبجدي عربي ثابت
  const sorted = [...categories].sort((a: any, b: any) => String(a.Name || '').localeCompare(String(b.Name || ''), 'ar'));
  const Chip = ({ label, count, on, onPress, icon, imageUrl }: any) => (
    <Pressable onPress={onPress} style={({ pressed }: any) => [nb.tabChip, on && nb.tabChipOn, pressed && { opacity: 0.85 }]}>
      {imageUrl ? <Image source={{ uri: resolveUrl(imageUrl) }} style={{ width: 54, height: 54, borderRadius: 14, marginHorizontal: 3, borderWidth: 1, borderColor: T.gold }} resizeMode="cover" /> : <Text style={{ fontSize: 17 }}>{icon}</Text>}
      <Text style={[nb.tabChipTxt, on && { color: '#fff' }]} numberOfLines={1}>{label}</Text>
      <View style={[nb.tabCount, on && { backgroundColor: '#fff3' }]}>
        <Text style={[nb.tabCountTxt, on && { color: '#fff' }]}>{count}</Text>
      </View>
    </Pressable>
  );
  return (
    <View style={nb.tabsBar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={nb.tabsRow}>
        <Chip icon="📚" label="كل الكتب" count={total} on={selected == null} onPress={() => onSelect(null)} />
        {sorted.map((c: any) => (
          <Chip key={c.id} icon="📂" imageUrl={c.image_url} label={c.Name} count={c.books_count || 0} on={selected === c.id} onPress={() => onSelect(c.id)} />
        ))}
      </ScrollView>
      {sel ? (
        <View style={nb.searchBox}>
          <Text>🔍</Text>
          <TranslatedTextInput style={nb.searchInput} value={search} onChangeText={onSearch} placeholder={`ابحث داخل قسم «${sel.Name}»...`} placeholderTextColor="#A69B88" />
          {search ? <TouchableOpacity onPress={() => onSearch('')}><Text style={{ color: T.muted }}>✕</Text></TouchableOpacity> : null}
        </View>
      ) : null}
    </View>
  );
}

export default function StudentHomeScreen() {
  const [language, setLanguage] = useState<'ar' | 'en'>('ar');
  const toggleLanguage = () => { const next = language === 'ar' ? 'en' : 'ar'; ACTIVE_LANGUAGE = next; setLanguage(next); };
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const [books, setBooks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [userData, setUserData] = useState<any>(null);
  const [myDownloads, setMyDownloads] = useState<any[]>([]);
  const [myBorrowings, setMyBorrowings] = useState<any[]>([]);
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
  const [selCat, setSelCat] = useState<number | null>(null);
  const [catSearch, setCatSearch] = useState('');
  useEffect(() => { if (categories.length && !categories.some((c: any) => Number(c.id) === Number(uploadCategoryId))) setUploadCategoryId(Number(categories[0].id)); }, [categories, uploadCategoryId]);
  const [detailBook, setDetailBook] = useState<any>(null);
  const [credits, setCredits] = useState<any>(null);
  const [partActivity, setPartActivity] = useState<any>(null);
  const [partTalent, setPartTalent] = useState('');
  const [partText, setPartText] = useState('');
  const [partBusy, setPartBusy] = useState(false);

  const fetchData = async () => {
    try {
      const stored = await AsyncStorage.getItem('userData');
      if (stored) {
        const parsed = JSON.parse(stored);
        setUserData(parsed);
        if (parsed.avatar_url || parsed.avatar) setStudentAvatar(parsed.avatar_url || parsed.avatar);
        if (parsed.id) {
          try {
            const rd = await fetch(`${API_BASE_URL}/users/${parsed.id}/downloads`, { headers: authHeader(parsed) });
            if (rd.ok) { const dl = await rd.json(); setMyDownloads(Array.isArray(dl) ? dl : []); }
          } catch (e) {}
          try {
            const rc = await fetch(`${API_BASE_URL}/me/credits`, { headers: authHeader(parsed) });
            if (rc.ok) setCredits(await rc.json());
          } catch (e) {}
          try {
            const rb = await fetch(`${API_BASE_URL}/borrowings/mine`, { headers: authHeader(parsed) });
            if (rb.ok) { const bl = await rb.json(); setMyBorrowings(Array.isArray(bl) ? bl : []); }
          } catch (e) {}
        }
      }

      const resBooks = await fetch(`${API_BASE_URL}/books`);
      if (resBooks.ok) setBooks(await resBooks.json());

      const resProj = await fetch(`${API_BASE_URL}/projects`);
      if (resProj.ok) setProjects(await resProj.json());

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

  const handleStudentUpload = async () => {
    if (uploading) return;
    if (!uploadTitle.trim()) { Alert.alert('تنبيه', 'املأ حقل العنوان'); return; }
    if (uploadType === 'book') {
      if (!uploadAuthor.trim()) { Alert.alert('تنبيه', 'املأ حقل المؤلف'); return; }
      if (!/^\d{4}/.test(uploadIssueDate.trim())) { Alert.alert('تنبيه', 'اختر سنة النشر'); return; }
      if (uploadCategoryId == null) { Alert.alert('تنبيه', 'لا توجد أقسام مكتبة متاحة. اطلب من الأدمن إضافة قسم أولاً.'); return; }
      if (!pickedFile || !(String(pickedFile.name || pickedFile.fileName || '').toLowerCase().endsWith('.pdf') || pickedFile.mimeType === 'application/pdf')) { Alert.alert('تنبيه', 'رفع ملف PDF للكتاب إلزامي. اختر ملف PDF قبل الإرسال.'); return; }
    } else {
      if (!uploadStudents.trim()) { Alert.alert('تنبيه', 'املأ حقل أسماء الطلبة'); return; }
      if (!uploadSupervisor.trim()) { Alert.alert('تنبيه', 'املأ حقل المشرف'); return; }
      if (!uploadDept.trim()) { Alert.alert('تنبيه', 'اختر القسم الأكاديمي'); return; }
      if (!pickedFile || !(String(pickedFile.name || pickedFile.fileName || '').toLowerCase().endsWith('.pdf') || pickedFile.mimeType === 'application/pdf')) { Alert.alert('تنبيه', 'رفع ملف PDF للمشروع إلزامي. اختر ملف PDF قبل الإرسال.'); return; }
    }
    if (!userData?.token) { Alert.alert('انتهت الجلسة', 'سجّل الدخول من جديد قبل إرسال الكتاب أو المشروع.'); return; }

    setUploading(true);
    try {
      const pdfUrl = pickedFile ? await uploadFileToServer(pickedFile) : '';
      const imageUrl = pickedImage ? await uploadFileToServer(pickedImage) : '';
      const endpoint = uploadType === 'book' ? `${API_BASE_URL}/books` : `${API_BASE_URL}/projects`;
      const payload = uploadType === 'book' ? {
        title: uploadTitle.trim(), author: uploadAuthor.trim(),
        department: categories.find((c: any) => Number(c.id) === Number(uploadCategoryId))?.Name || '',
        category_id: uploadCategoryId,
        publication_year: Number((uploadIssueDate || '').slice(0, 4)) || new Date().getFullYear(), publication_date: uploadIssueDate.trim() || null,
        pdf_url: pdfUrl, image_url: imageUrl,
      } : {
        title: uploadTitle.trim(), department: uploadDept, students: uploadStudents.trim(),
        supervisor: uploadSupervisor.trim(), pdf_url: pdfUrl, image_url: imageUrl,
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader(userData) },
        body: JSON.stringify(payload),
      });
      const data: any = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `تعذر حفظ البيانات (HTTP ${response.status})`);

      Alert.alert('تم الإرسال بنجاح 🌟', data.message || 'تم إرسال العنصر إلى الإدارة للمراجعة والموافقة.');
      setUploadTitle(''); setUploadAuthor(''); setUploadIssueDate(`${new Date().getFullYear()}-01-01`); setUploadStudents(''); setUploadSupervisor('');
      setPickedFile(null); setPickedImage(null); setModalType(null);
      await fetchData();
    } catch (e: any) {
      Alert.alert('تعذر إكمال الرفع', e?.message || 'تحقق من اتصال الخادم والملفات المختارة ثم أعد المحاولة.');
    } finally {
      setUploading(false);
    }
  };

  // الملفات المحمية تُفتح بالتوكن حتى لا يمكن تجاوز شرط "كتاب مقابل كتاب" بمعرفة الرابط
  const withToken = (u: string) => (u.startsWith(SERVER_URL) && userData?.token ? `${u}${u.includes('?') ? '&' : '?'}token=${encodeURIComponent(userData.token)}` : u);

  const openPdf = async (url: string, bookId?: number) => {
    if (!url) { Alert.alert('تنبيه', 'لا يتوفر ملف PDF مرفق لهذا العنصر.'); return; }
    if (!userData?.token) { Alert.alert('تنبيه', 'سجّل الدخول لقراءة الملفات.'); return; }
    const full = resolveUrl(url);
    if (bookId) {
      try {
        const access = await fetch(`${API_BASE_URL}/books/${bookId}/download`, { method: 'POST', headers: authHeader(userData) });
        const accessData = await access.json().catch(() => ({}));
        if (!access.ok) { Alert.alert('تعذر فتح الكتاب', accessData.error || 'لا تملك صلاحية قراءة هذا الكتاب حالياً.'); return; }
      } catch { Alert.alert('تعذر الاتصال', 'تحقق من اتصال الخادم ثم حاول مرة أخرى.'); return; }
    }
    Linking.openURL(withToken(full)).catch(() => Alert.alert('خطأ', 'تعذر فتح الملف'));
    if (bookId) setTimeout(fetchData, 1500);
  };

  // تنزيل الكتاب كملف مع تسجيل العملية باسم الطالب (بعد فحص الصلاحية: غير متاح / كتاب مقابل كتاب)
  const downloadBook = async (b: any) => {
    if (!b.pdf_url) { Alert.alert('تنبيه', 'لا يتوفر ملف لهذا الكتاب للتنزيل.'); return; }
    if (!userData?.id) { Alert.alert('تنبيه', 'سجّل الدخول كطالب لتتمكن من التنزيل.'); return; }
    const id = b.id || b.BookID;
    try {
      const r = await fetch(`${API_BASE_URL}/books/${id}/access`, { headers: authHeader(userData) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.allowed === false) { Alert.alert('التنزيل غير متاح', j.message || j.error || 'لا تملك صلاحية التنزيل حالياً.'); return; }
    } catch { Alert.alert('تعذر الاتصال', 'تحقق من اتصال الخادم ثم أعد المحاولة.'); return; }
    const url = `${API_BASE_URL}/books/${id}/download-file?token=${encodeURIComponent(userData.token || '')}`;
    Linking.openURL(url).catch(() => Alert.alert('خطأ', 'تعذر بدء التنزيل'));
    setTimeout(fetchData, 1500);
  };

  const submitParticipation = async () => {
    if (!partActivity) return;
    if (!partTalent.trim()) { Alert.alert('تنبيه', 'اكتب موهبتك أو مشاركتك'); return; }
    setPartBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/activities/${partActivity.id}/participate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader(userData) },
        body: JSON.stringify({ talent: partTalent.trim(), participation: partText.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      Alert.alert(res.ok ? 'تم ✅' : 'تنبيه', data.message || data.error || '');
      if (res.ok) { setPartActivity(null); setPartTalent(''); setPartText(''); }
    } catch { Alert.alert('خطأ', 'تعذر الاتصال بالخادم'); }
    finally { setPartBusy(false); }
  };

  const fmtDateTime = (d: any) => {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '';
    return `${dt.toLocaleDateString('ar-LY')}  ${dt.toLocaleTimeString('ar-LY')}`;
  };

  // حجز نسخة ورقية من المكتبة (يُسجَّل في قاعدة البيانات ويصل الطالب تأكيد بالبريد)
  const handleBookBooking = async (b: any) => {
    if (!userData?.token) { Alert.alert('تنبيه', 'سجّل الدخول كطالب لتتمكن من الحجز.'); return; }
    if (b.PhysicalStatus && b.PhysicalStatus !== 'available') {
      Alert.alert('غير متاح حالياً', `${b.PhysicalLabel}${b.NextDueDate ? `\nأقرب موعد متوقع للإرجاع: ${b.NextDueDate}` : ''}`);
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/borrowings/request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader(userData) },
        body: JSON.stringify({ book_id: b.id, days: 7 }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        Alert.alert('حجز كتاب 📚', `${data.message}\n⏳ آخر موعد للاستلام: ${data.pickup_deadline}\n📅 موعد الإرجاع بعد الاستلام: خلال 7 أيام\nتم إرسال تأكيد إلى بريدك الإلكتروني.`);
        fetchData();
      } else {
        Alert.alert('تنبيه', data.error || 'تعذر حجز الكتاب');
      }
    } catch (e) { Alert.alert('خطأ', 'تعذر الاتصال بالخادم'); }
  };

  const cancelReservation = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/borrowings/${id}/cancel`, { method: 'PUT', headers: authHeader(userData) });
      const data = await res.json().catch(() => ({}));
      Alert.alert(res.ok ? 'تم ✅' : 'تنبيه', data.message || data.error || '');
      fetchData();
    } catch (e) { Alert.alert('خطأ', 'تعذر الاتصال بالخادم'); }
  };

  const BORROW_STATUS_AR: Record<string, string> = { Reserved: 'محجوز بانتظار الاستلام', Borrowed: 'مستعار', Returned: 'تم الإرجاع', Cancelled: 'ملغي' };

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
      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        
        {/* الشريط العلوي */}
        <View style={[styles.topNavbar, !isWide && styles.topNavbarMobile]}>
          <View style={styles.logoGroup}>
            <Image source={require('../../assets/images/مكتبة .png')} style={styles.logoImg} />
            <View>
              <Text style={styles.libTitleText}>مكتبة كلية العلوم - جامعة الزنتان</Text>
              <Text style={styles.libSubTitleText}>Faculty of Science Electronic Library</Text>
            </View>
          </View>
          
          <View style={[styles.searchContainer, !isWide && styles.searchContainerMobile]}>
            <TranslatedTextInput 
              style={styles.searchInput} 
              placeholder="ابحث عن كتاب، مؤلف، مشروع، أو نشاط..." 
              placeholderTextColor="#A69B88"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <Text style={{ fontSize: 18 }}>🔍</Text>
          </View>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change language" style={[styles.langBtn, !isWide && { alignSelf: 'flex-start' }]} onPress={toggleLanguage}>
            <Text style={styles.langBtnTxt}>🌐 {language === 'ar' ? 'English' : 'عربي'}</Text>
          </TouchableOpacity>
        </View>

        <CategoriesSection categories={categories} selected={selCat} onSelect={(id: number | null) => { setSelCat(id); setCatSearch(''); setView('books'); }}
          search={catSearch} onSearch={setCatSearch} total={books.length} resolveUrl={resolveUrl} />

        <View style={[styles.mainLayout, !isWide && styles.mainLayoutMobile]}>

          {/* الملف الشخصي وجانبية الطالب */}
          <View style={[styles.sidebarCard, !isWide && styles.fullWidthMobile]}>
            <Text style={styles.sectionHeadTitle}>الملف الشخصي</Text>
            <TouchableOpacity style={styles.avatarContainer} onPress={() => pickImageFile(true)}>
              {studentAvatar ? (
                <Image source={{ uri: resolveUrl(studentAvatar) }} style={styles.avatarCircleImg} />
              ) : (
                <View style={styles.avatarCircle}><Text style={{ fontSize: 34 }}>🎓</Text></View>
              )}
              <Text style={{ fontSize: 12, color: C.primary, marginTop: 4, fontWeight: 'bold' }}>تغيير الصورة الشخصية 📷</Text>
            </TouchableOpacity>

            <Text style={styles.studentName}>{userData?.name || 'طالب جامعة الزنتان'}</Text>
            <Text style={styles.studentInfo}>{userData?.email || 'student@zentan.edu.ly'}</Text>
            <Text style={styles.studentInfo}>رقم القيد: {userData?.id ? `10${userData.id}89` : '104589'}</Text>

            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <NotificationsBell api={API_BASE_URL} token={userData?.token} />
              <TouchableOpacity style={[styles.qrBtnStyle, { width: 'auto', flex: 1, marginHorizontal: 8 }]} onPress={() => setScanVisible(true)}>
                <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 16 }}>📷 بحث بمسح الباركود</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.qrBtnStyle} onPress={() => { setQrModal(true); loadStudentQr(); }}>
              <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 14 }}>عرض كود الـ QR الخاص بي 📱</Text>
            </TouchableOpacity>

            <View style={styles.verifiedBadgeRow}>
              <Text style={{ fontSize: 14, color: C.green, fontWeight: 'bold' }}>حساب طالب موثق ✔</Text>
            </View>

            <TouchableOpacity style={styles.sideLinkRow} onPress={() => setPassModal(true)}>
              <Text style={styles.sideLinkTxt}>🔑 تغيير كلمة المرور والخصوصية</Text>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity style={styles.menuItemRow} onPress={() => setModalType('books')}><Text style={styles.menuIcon}>📚</Text><Text style={styles.menuTxt}>تصفح جميع الكتب ({books.length})</Text></TouchableOpacity>
            <TouchableOpacity style={styles.menuItemRow} onPress={() => setModalType('projects')}><Text style={styles.menuIcon}>🎓</Text><Text style={styles.menuTxt}>مشاريع التخرج ({projects.length})</Text></TouchableOpacity>
            <TouchableOpacity style={styles.menuItemRow} onPress={() => setFavOnly(!favOnly)}><Text style={styles.menuIcon}>{favOnly ? '❤️' : '🤍'}</Text><Text style={styles.menuTxt}>{favOnly ? 'عرض كل الكتب' : `مفضلتي (${prefs.favs.length})`}</Text></TouchableOpacity>
            <TouchableOpacity style={styles.menuItemRow} onPress={() => setModalType('my_books')}><Text style={styles.menuIcon}>📥</Text><Text style={styles.menuTxt}>تنزيلاتي ({myDownloads.length})</Text></TouchableOpacity>
            <TouchableOpacity style={styles.menuItemRow} onPress={() => setModalType('my_borrowings')}><Text style={styles.menuIcon}>📖</Text><Text style={styles.menuTxt}>حجوزاتي واستعاراتي ({myBorrowings.filter(x => x.Status === 'Reserved' || x.Status === 'Borrowed').length})</Text></TouchableOpacity>
            <TouchableOpacity style={styles.menuItemRow} onPress={() => setModalType('activities')}><Text style={styles.menuIcon}>🏛️</Text><Text style={styles.menuTxt}>أنشطة الكلية والمكتبة</Text></TouchableOpacity>

            <TouchableOpacity style={styles.logoutBtn} onPress={async () => { await AsyncStorage.removeItem('userData'); router.replace('/index'); }}>
              <Text style={{ color: C.red, fontWeight: 'bold', textAlign: 'center' }}>تسجيل الخروج 🚪</Text>
            </TouchableOpacity>
          </View>

          {/* القسم الوسطي لعرض الكتب والمشاريع مع الصور */}
          <View style={[styles.centerContentArea, !isWide && styles.fullWidthMobile]}>
            
            <View style={styles.actionsTopRow}>
              <TouchableOpacity style={[styles.actionCardBox, view === 'books' && styles.actionCardOn]} onPress={() => setView('books')}>
                <View style={styles.actionIconBox}><Text style={{ fontSize: 26 }}>📚</Text></View>
                <Text style={styles.actionCardTitle}>الكتب</Text>
                <Text style={styles.actionCardSub}>{books.length} كتاب متاح</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.actionCardBox, view === 'projects' && styles.actionCardOn]} onPress={() => setView('projects')}>
                <View style={styles.actionIconBox}><Text style={{ fontSize: 26 }}>🎓</Text></View>
                <Text style={styles.actionCardTitle}>المشاريع</Text>
                <Text style={styles.actionCardSub}>{projects.length} مشروع تخرج</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={[styles.uploadBtn, { marginTop: 0 }]} onPress={() => { setUploadType('book'); setModalType('upload'); }}>
              <Text style={styles.uploadBtnText}>📤 رفع كتاب أو مشروع</Text>
            </TouchableOpacity>

            {credits?.required ? (
              <View style={styles.creditsBanner}>
                <Text style={{ color: C.dark, fontWeight: '900', textAlign: 'right' }}>🔁 شرط «كتاب مقابل كتاب» مفعّل</Text>
                <Text style={{ color: C.muted, textAlign: 'right', marginTop: 4, lineHeight: 20 }}>
                  رصيدك الحالي: {credits.remaining} (رفعتَ {credits.uploaded} معتمداً · نزّلتَ {credits.downloaded}). ارفع كتاباً وبعد موافقة الإدارة يُفتح لك التنزيل والقراءة.
                </Text>
              </View>
            ) : null}

            <TopBooksSection api={API_BASE_URL} resolveUrl={resolveUrl} onOpen={(b) => { const full = books.find(x => x.id === b.id); setDetailBook(full || b); }} />

            {view === 'books' ? (
              <View style={styles.booksSectionCard}>
                {selCat != null ? (
                  <TouchableOpacity onPress={() => { setSelCat(null); setCatSearch(''); setSearchQuery(''); setView('books'); }} style={{ alignSelf: 'flex-start', marginBottom: 10, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: C.soft, borderWidth: 1, borderColor: C.border }}>
                    <Text style={{ color: C.dark, fontWeight: '900' }}>↩ {language === 'en' ? 'Back to student home' : 'العودة إلى واجهة الطالب'}</Text>
                  </TouchableOpacity>
                ) : null}
                <View style={styles.subHeaderRow}>
                  <Text style={styles.subHeaderTitle}>{selCat != null ? (categories.find(c => c.id === selCat)?.Name || 'القسم') : 'الكتب العلمية والمراجع المتاحة'} 📚</Text>
                  <Text style={{ color: C.primary, fontWeight: 'bold', fontSize: 14 }}>({filteredBooks.length})</Text>
                </View>
                {filteredBooks.length === 0 ? (
                  <Text style={{ textAlign: 'center', color: C.muted, padding: 20 }}>لا توجد كتب مطابقة</Text>
                ) : (
                  <View style={styles.booksGridContainer}>
                    {filteredBooks.slice(0, 60).map((b, index) => (
                      <BookCard key={b.id || index} b={b} resolveUrl={resolveUrl} onOpen={setDetailBook} w={cardW} coverH={coverH} />
                    ))}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.booksSectionCard}>
                <View style={styles.subHeaderRow}>
                  <Text style={styles.subHeaderTitle}>مشاريع التخرج الرقمية 🎓</Text>
                  <Text style={{ color: C.primary, fontWeight: 'bold', fontSize: 14 }}>({filteredProjects.length})</Text>
                </View>
                {filteredProjects.length === 0 ? (
                  <Text style={{ textAlign: 'center', color: C.muted, padding: 20 }}>لا توجد مشاريع تخرج مسجلة</Text>
                ) : (
                  <View style={styles.booksGridContainer}>
                    {filteredProjects.map((p, index) => (
                      <View key={p.id || index} style={[nb.card, { width: cardW }]}>
                        {p.image_url ? <Image source={{ uri: resolveUrl(p.image_url) }} style={nb.cover} resizeMode="cover" /> : <View style={nb.coverMock}><Text style={{ fontSize: 34 }}>🎓</Text></View>}
                        <Text style={nb.title} numberOfLines={2}>{p.Title}</Text>
                        <Text style={nb.meta} numberOfLines={2}>{p.Department || ''}{p.Students ? ` | ${p.Students}` : ''}</Text>
                        <View style={nb.btnRow}>
                          <Pressable disabled={!p.pdf_url} onPress={() => openPdf(p.pdf_url)} style={[nb.btnGold, !p.pdf_url && nb.dis]}><Text style={nb.btnGoldTxt}>📖 قراءة</Text></Pressable>
                          <Pressable disabled={!p.pdf_url} onPress={() => openPdf(p.pdf_url)} style={[nb.btnBeige, !p.pdf_url && nb.dis]}><Text style={nb.btnBeigeTxt}>⬇️ تنزيل</Text></Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

          </View>

          {/* الجانبية اليمنى (معلومات الكلية والأنشطة) */}
          <View style={[styles.rightSidebarArea, !isWide && styles.fullWidthMobile]}>
            <View style={styles.infoWidgetCard}>
              <Text style={styles.widgetTitle}>معلومات الكلية والمكتبة</Text>
              <View style={styles.libraryImageBanner}>
                <Image source={require('../../assets/images/tabIcons/6.jpg')} style={{ width: '100%', height: 90, borderRadius: 10 }} />
              </View>
              <View style={styles.infoRowDetails}>
                <Text style={styles.infoTextKey}>أوقات الدوام:</Text>
                <Text style={styles.infoTextVal}>الأحد - الخميس (8م - 4م) 🕒</Text>
              </View>
              <View style={styles.infoRowDetails}>
                <Text style={styles.infoTextKey}>المقر:</Text>
                <Text style={styles.infoTextVal}>كلية العلوم - جامعة الزنتان 🏛️</Text>
              </View>
            </View>

            <View style={styles.infoWidgetCard}>
              <Text style={styles.widgetTitle}>أنشطة وفعاليات المكتبة 📅</Text>
              {filteredActivities.length === 0 ? (
                <Text style={{ fontSize: 13, color: C.muted }}>لا توجد نشاطات حالياً</Text>
              ) : (
                filteredActivities.slice(0, 4).map((act, i) => (
                  <View key={i} style={styles.timelineItem}>
                    <Text style={styles.timelineDate}>{new Date(act.ActivityDate || Date.now()).toLocaleDateString()}</Text>
                    <Text style={styles.timelineTitle}>{act.Title}</Text>
                    <Text style={{ fontSize: 12, color: C.muted }} numberOfLines={1}>{act.Description}</Text>
                  </View>
                ))
              )}
            </View>
          </View>

        </View>
      </ScrollView>

      {/* نافذة الرفع مع خيار إضافة صورة الغلاف */}
      <BarcodeSearch api={API_BASE_URL} visible={scanVisible} onClose={() => setScanVisible(false)} onFound={(b) => { setFavOnly(false); setSearchQuery(String(b.Title || '')); }} />

      <Modal visible={modalType !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <TouchableOpacity style={{ alignSelf: 'flex-end', marginBottom: 10 }} onPress={() => setModalType(null)}>
              <Text style={{ fontWeight: 'bold', color: C.dark }}>إغلاق ✕</Text>
            </TouchableOpacity>

            {modalType === 'books' && (
              <ScrollView style={{ maxHeight: 400 }}>
                <Text style={styles.modalTitle}>جميع الكتب الرقمية المتاحة للقراءة والتحميل</Text>
                {books.map(b => (
                  <View key={b.id} style={styles.itemRow}>
                    <Text style={{ fontWeight: 'bold', color: C.dark }}>{b.Title} - {b.Author}</Text>
                    <Text style={{ fontSize: 13, color: C.primary, marginBottom: 4 }}>القسم: {b.Department || 'عام'}</Text>
                    {b.pdf_url ? (
                      <TouchableOpacity onPress={() => openPdf(b.pdf_url, b.id)}>
                        <Text style={{ color: C.green, fontWeight: 'bold' }}>قراءة PDF فوراً 📖</Text>
                      </TouchableOpacity>
                    ) : null}
                    {b.pdf_url ? (
                      <TouchableOpacity onPress={() => downloadBook(b)}>
                        <Text style={{ color: C.blue, fontWeight: 'bold', marginTop: 4 }}>تنزيل الكتاب ⬇️</Text>
                      </TouchableOpacity>
                    ) : null}
                    {b.HasPhysical ? (
                      <View style={{ marginTop: 6 }}>
                        <Text style={{ fontSize: 13, fontWeight: 'bold', color: b.PhysicalStatus === 'available' ? C.green : C.red }}>
                          {b.PhysicalStatus === 'available' ? '🟢 متوفر للاستعارة (نسخة ورقية)' : `🔴 ${b.PhysicalLabel}${b.NextDueDate ? ` - متوقع إرجاعه: ${b.NextDueDate}` : ''}`}
                        </Text>
                        {b.PhysicalStatus === 'available' ? (
                          <TouchableOpacity onPress={() => handleBookBooking(b)}>
                            <Text style={{ color: C.primary, fontWeight: 'bold', marginTop: 4 }}>حجز النسخة الورقية 📚</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : (!b.pdf_url ? <Text style={{ fontSize: 13, color: C.muted }}>لا تتوفر نسخة للقراءة أو الاستعارة</Text> : null)}
                  </View>
                ))}
              </ScrollView>
            )}

            {modalType === 'projects' && (
              <ScrollView style={{ maxHeight: 400 }}>
                <Text style={styles.modalTitle}>مشاريع التخرج المعتمدة</Text>
                {projects.map(p => (
                  <View key={p.id} style={styles.itemRow}>
                    <Text style={{ fontWeight: 'bold', color: C.dark }}>🎓 {p.Title}</Text>
                    <Text style={{ fontSize: 13, color: C.muted }}>القسم: {p.Department} | الطلبة: {p.Students}</Text>
                    {p.pdf_url && (
                      <TouchableOpacity onPress={() => openPdf(p.pdf_url)}>
                        <Text style={{ color: C.green, fontWeight: 'bold', marginTop: 4 }}>تحميل وقراءة المشروع PDF 📄</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </ScrollView>
            )}

            {modalType === 'my_books' && (
              <ScrollView style={{ maxHeight: 400 }}>
                <Text style={styles.modalTitle}>📥 تنزيلاتي ({myDownloads.length})</Text>
                {myDownloads.length === 0 ? (
                  <Text style={{ textAlign: 'center', color: C.muted, padding: 20 }}>لم تقم بتنزيل أي كتاب بعد</Text>
                ) : myDownloads.map(d => (
                  <View key={d.id} style={styles.itemRow}>
                    <Text style={{ fontWeight: 'bold', color: C.dark, textAlign: 'right' }}>📌 {d.BookTitle}</Text>
                    {d.Author ? <Text style={{ fontSize: 13, color: C.muted, textAlign: 'right' }}>المؤلف: {d.Author}</Text> : null}
                    <Text style={{ fontSize: 13, color: C.primary, textAlign: 'right', marginTop: 2 }}>🕒 {fmtDateTime(d.DownloadedAt)}</Text>
                    <TouchableOpacity onPress={() => downloadBook({ id: d.BookID, pdf_url: 'x' })}>
                      <Text style={{ color: C.blue, fontWeight: 'bold', marginTop: 4, textAlign: 'right' }}>إعادة التنزيل ⬇️</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {modalType === 'my_borrowings' && (
              <ScrollView style={{ maxHeight: 400 }}>
                <Text style={styles.modalTitle}>📖 حجوزاتي واستعاراتي ({myBorrowings.length})</Text>
                {myBorrowings.length === 0 ? (
                  <Text style={{ textAlign: 'center', color: C.muted, padding: 20 }}>لا توجد حجوزات أو استعارات</Text>
                ) : myBorrowings.map(r => (
                  <View key={r.id} style={styles.itemRow}>
                    <Text style={{ fontWeight: 'bold', color: C.dark, textAlign: 'right' }}>📌 {r.BookTitle}</Text>
                    <Text style={{ fontSize: 13, fontWeight: 'bold', textAlign: 'right', marginTop: 2, color: r.IsOverdue ? C.red : C.primary }}>
                      {r.IsOverdue ? '⚠️ متأخر - ' : ''}{BORROW_STATUS_AR[r.Status] || r.Status}
                    </Text>
                    {r.Status === 'Reserved' ? <Text style={{ fontSize: 13, color: C.muted, textAlign: 'right' }}>⏳ آخر موعد للاستلام: {r.PickupDeadline}{r.Location ? `  |  المكان: ${r.Location}` : ''}</Text> : null}
                    {r.BorrowDate ? <Text style={{ fontSize: 13, color: C.muted, textAlign: 'right' }}>📥 تاريخ الاستلام: {r.BorrowDate}</Text> : null}
                    {r.Status === 'Borrowed' ? <Text style={{ fontSize: 13, color: C.muted, textAlign: 'right' }}>📅 موعد الإرجاع: {r.DueDate}</Text> : null}
                    {r.ReturnDate ? <Text style={{ fontSize: 13, color: C.muted, textAlign: 'right' }}>✅ تاريخ التسليم: {r.ReturnDate}</Text> : null}
                    {r.Status === 'Reserved' ? (
                      <TouchableOpacity onPress={() => cancelReservation(r.id)}>
                        <Text style={{ color: C.red, fontWeight: 'bold', marginTop: 4, textAlign: 'right' }}>إلغاء الحجز ✕</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            )}

            {modalType === 'activities' && (
              <ScrollView style={{ maxHeight: 400 }}>
                <Text style={styles.modalTitle}>🏛️ أنشطة وفعاليات كلية العلوم والمكتبة</Text>
                {activities?.map((a: any, i: number) => (
                  <View key={i} style={styles.itemRow}>
                    <Text style={{ fontWeight: 'bold', color: C.dark }}>{a.Title}</Text>
                    <Text style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>{a.Description}</Text>
                    <Text style={{ fontSize: 12, color: C.gold, marginTop: 4 }}>التاريخ: {new Date(a.ActivityDate || Date.now()).toLocaleDateString()}</Text>
                    <TouchableOpacity style={[styles.uploadBtn, { marginTop: 8, paddingVertical: 8 }]} onPress={() => { setModalType(null); setPartActivity(a); }}>
                      <Text style={styles.uploadBtnText}>✋ شارك في هذا النشاط</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {modalType === 'upload' && (
              <ScrollView style={{ maxHeight: 480 }}>
                <Text style={styles.modalTitle}>📤 رفع كتاب أو مشروع تخرج</Text>
                
                <View style={[{ gap: 10, marginBottom: 10 }, { flexDirection: 'row-reverse' }]}>
                  <TouchableOpacity style={[styles.chipTab, uploadType === 'book' && { backgroundColor: C.primary }]} onPress={() => setUploadType('book')}>
                    <Text style={[styles.chipTabTxt, uploadType === 'book' && { color: '#FFF' }]}>رفع كتاب</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.chipTab, uploadType === 'project' && { backgroundColor: C.primary }]} onPress={() => setUploadType('project')}>
                    <Text style={[styles.chipTabTxt, uploadType === 'project' && { color: '#FFF' }]}>مشروع تخرج</Text>
                  </TouchableOpacity>
                </View>

                <TranslatedTextInput style={styles.input} placeholder="عنوان الكتاب أو المشروع *" value={uploadTitle} onChangeText={setUploadTitle} placeholderTextColor="#A69B88" />
                
                {uploadType === 'book' && (
                  <>
                    <TranslatedTextInput style={styles.input} placeholder="اسم المؤلف" value={uploadAuthor} onChangeText={setUploadAuthor} placeholderTextColor="#A69B88" />
                    <TranslatedTextInput style={styles.input} placeholder="تاريخ إصدار الكتاب (YYYY-MM-DD)" value={uploadIssueDate} onChangeText={setUploadIssueDate} placeholderTextColor="#A69B88" />
                  </>
                )}

                {uploadType === 'project' && (
                  <>
                    <TranslatedTextInput style={styles.input} placeholder="أسماء الطلبة المشاركين" value={uploadStudents} onChangeText={setUploadStudents} placeholderTextColor="#A69B88" />
                    <TranslatedTextInput style={styles.input} placeholder="الأستاذ المشرف" value={uploadSupervisor} onChangeText={setUploadSupervisor} placeholderTextColor="#A69B88" />
                  </>
                )}

                {uploadType === 'book' ? (
                  <>
                    <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.dark, marginBottom: 6, textAlign: 'right' }}>أقسام المكتبة:</Text>
                    {categories.length ? <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                      {categories.map((category: any) => (
                        <TouchableOpacity key={category.id} style={[styles.deptChip, Number(uploadCategoryId) === Number(category.id) && { backgroundColor: C.primary, borderColor: C.primary }]} onPress={() => setUploadCategoryId(Number(category.id))}>
                          <Text style={[styles.deptChipTxt, Number(uploadCategoryId) === Number(category.id) && { color: '#FFF' }]}>{category.Name}</Text>
                        </TouchableOpacity>
                      ))}
                    </View> : <Text style={{ color: C.muted, textAlign: 'right', marginBottom: 10 }}>لا توجد أقسام مكتبة. اطلب من الأدمن إضافة الأقسام أولاً.</Text>}
                  </>
                ) : (
                  <>
                    <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.dark, marginBottom: 6, textAlign: 'right' }}>اختر القسم الأكاديمي:</Text>
                    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                      {DEPARTMENTS.map(d => (
                        <TouchableOpacity key={d} style={[styles.deptChip, uploadDept === d && { backgroundColor: C.primary, borderColor: C.primary }]} onPress={() => setUploadDept(d)}>
                          <Text style={[styles.deptChipTxt, uploadDept === d && { color: '#FFF' }]}>{d}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                <TouchableOpacity style={styles.filePickerBox} onPress={pickDocument}>
                  <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.dark }}>
                    {pickedFile ? `📄 ملف PDF: ${pickedFile.name}` : '📁 اختر ملف PDF للكتاب أو المشروع *'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.filePickerBox, { borderColor: C.gold }]} onPress={() => pickImageFile(false)}>
                  <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.primary }}>
                    {pickedImage ? `🖼️ تم اختيار صورة الغلاف: ${pickedImage.fileName || 'صورة مضافة'}` : '🖼️ إرفاق صورة غلاف للكتاب/المشروع (اختياري)'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.uploadBtn, uploading && { opacity: 0.6 }]} disabled={uploading} onPress={handleStudentUpload}>
                  <Text style={styles.uploadBtnText}>{uploading ? 'جاري رفع الملفات وحفظ البيانات...' : 'إرسال ونشر الملف 🚀'}</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

          </View>
        </View>
      </Modal>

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

            <Text style={styles.modalTitle}>📱 بطاقة التعريف الرقمية للطالب</Text>
            <View style={styles.qrCardContainer}>
              {studentAvatar ? (
                <Image source={{ uri: resolveUrl(studentAvatar) }} style={styles.avatarCircleImg} />
              ) : (
                <View style={styles.qrAvatarBox}><Text style={{ fontSize: 32 }}>🎓</Text></View>
              )}
              <Text style={{ fontWeight: 'bold', fontSize: 17, color: C.dark, marginTop: 8 }}>{userData?.name || 'طالب جامعة الزنتان'}</Text>
              <Text style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>{userData?.email || 'student@zentan.edu.ly'}</Text>
              
              <View style={[styles.qrGraphicBox, { minWidth: 230, minHeight: 230, alignItems: 'center', justifyContent: 'center' }]}>
                {qrLoading ? <ActivityIndicator size="large" color={C.primary} /> :
                  studentQr ? <QRCode value={studentQr} size={210} color="#241D12" background="#FFFFFF" quiet={3} /> :
                  <Text style={{ color: C.muted, textAlign: 'center' }}>تعذر تحميل رمز QR. أغلق البطاقة وحاول مرة أخرى.</Text>}
              </View>
              <Text style={{ fontSize: 11, color: C.muted, marginTop: 5 }}>امسح الرمز للتحقق من عضوية الطالب</Text>

              <View style={styles.qrRoleBadge}>
                <Text style={{ color: C.primary, fontSize: 13, fontWeight: 'bold' }}>طالب مسجل - جامعة الزنتان</Text>
              </View>
            </View>

            <TouchableOpacity style={[styles.uploadBtn, { width: '100%', marginTop: 15 }]} onPress={() => setQrModal(false)}>
              <Text style={styles.uploadBtnText}>إغلاق البطاقة</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <BookDetailModal book={detailBook} books={books} prefs={prefs} resolveUrl={resolveUrl}
        onClose={() => setDetailBook(null)} onOpen={setDetailBook}
        onRead={(x: any) => openPdf(x.pdf_url, x.id)} onDownload={downloadBook} />

      {/* نافذة طلب المشاركة في نشاط/مسابقة */}
      <Modal visible={partActivity !== null} transparent animationType="fade" onRequestClose={() => setPartActivity(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 420 }]}>
            <TouchableOpacity style={{ alignSelf: 'flex-end' }} onPress={() => setPartActivity(null)}><Text style={{ fontWeight: 'bold', color: C.dark }}>إغلاق ✕</Text></TouchableOpacity>
            <Text style={styles.modalTitle}>✋ المشاركة في: {partActivity?.Title}</Text>
            <TranslatedTextInput style={styles.input} placeholder="موهبتك أو نوع مشاركتك *" value={partTalent} onChangeText={setPartTalent} placeholderTextColor="#A69B88" />
            <TranslatedTextInput style={[styles.input, { height: 90, textAlignVertical: 'top' }]} multiline placeholder="تفاصيل عن مشاركتك (اختياري)" value={partText} onChangeText={setPartText} placeholderTextColor="#A69B88" />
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
    width: '100%', maxWidth: 1500, backgroundColor: C.card, borderRadius: 16,
    paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row-reverse',
    justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: C.border, marginBottom: 15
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
    width: 250, backgroundColor: C.card, borderRadius: 16, padding: 15,
    borderWidth: 1, borderColor: C.border, alignItems: 'center'
  },
  sectionHeadTitle: { fontSize: 16, fontWeight: 'bold', color: C.dark, marginBottom: 10, textAlign: 'right', width: '100%' },
  avatarContainer: { alignItems: 'center', marginBottom: 10 },
  avatarCircle: { width: 70, height: 70, borderRadius: 35, backgroundColor: C.soft, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  avatarCircleImg: { width: 70, height: 70, borderRadius: 35, borderWidth: 2, borderColor: C.gold },
  studentName: { fontSize: 15, fontWeight: 'bold', color: C.dark, textAlign: 'center', marginTop: 4 },
  studentInfo: { fontSize: 12, color: C.muted, marginTop: 2, textAlign: 'center' },
  
  qrBtnStyle: { backgroundColor: C.primary, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, marginVertical: 6, width: '100%', alignItems: 'center' },
  verifiedBadgeRow: { backgroundColor: C.green + '15', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 10, marginVertical: 4, width: '100%', alignItems: 'center' },
  sideLinkRow: { paddingVertical: 6, width: '100%', alignItems: 'center' },
  sideLinkTxt: { fontSize: 13, color: C.primary, fontWeight: 'bold' },
  menuDivider: { width: '100%', height: 1, backgroundColor: C.border, marginVertical: 10 },
  menuItemRow: { flexDirection: 'row-reverse', alignItems: 'center', width: '100%', paddingVertical: 8, gap: 10 },
  menuIcon: { fontSize: 17 },
  menuTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark },
  logoutBtn: { width: '100%', marginTop: 15, paddingVertical: 8, backgroundColor: C.soft, borderRadius: 10 },

  centerContentArea: { flex: 1, gap: 15 },
  actionsTopRow: { flexDirection: 'row-reverse', gap: 12 },
  actionCardOn: { backgroundColor: '#FFF3D1', borderColor: C.primary, borderWidth: 2 },
  creditsBanner: { backgroundColor: '#FFF3D1', borderColor: C.gold, borderWidth: 1, borderRadius: 14, padding: 12 },
  actionCardBox: {
    flex: 1, backgroundColor: C.card, borderRadius: 16, padding: 16,
    alignItems: 'center', borderWidth: 1, borderColor: C.border
  },
  actionIconBox: { width: 45, height: 45, borderRadius: 22.5, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  actionCardTitle: { fontSize: 15, fontWeight: 'bold', color: C.dark, textAlign: 'center' },
  actionCardSub: { fontSize: 12, color: C.muted, marginTop: 3, textAlign: 'center' },

  booksSectionCard: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border },
  subHeaderRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  subHeaderTitle: { fontSize: 17, fontWeight: 'bold', color: C.dark },
  booksGridContainer: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' },
  
  bookItemCard: {
    width: '48%', backgroundColor: C.soft, borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: C.border, alignItems: 'center'
  },
  bookCoverMock: { width: '100%', height: 100, backgroundColor: '#E5DCC9', borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8, padding: 6 },
  bookCoverImg: { width: '100%', height: 110, borderRadius: 10, marginBottom: 8 },
  bookCoverTitle: { fontSize: 12, fontWeight: 'bold', color: C.dark, textAlign: 'center', marginTop: 4 },
  bookTitleTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark, textAlign: 'center' },
  bookAuthorTxt: { fontSize: 12, color: C.muted, textAlign: 'center', marginBottom: 8 },
  bookCardButtonsRow: { flexDirection: 'row-reverse', gap: 6, width: '100%' },
  readNowBtn: { flex: 1, backgroundColor: C.primary, paddingVertical: 6, borderRadius: 8, alignItems: 'center' },
  reserveBtn: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.gold, paddingVertical: 6, borderRadius: 8, alignItems: 'center' },
  downloadBtn: { width: '100%', backgroundColor: C.blue, paddingVertical: 6, borderRadius: 8, alignItems: 'center', marginTop: 6 },
  btnWhiteTxt: { color: '#FFF', fontSize: 13, fontWeight: 'bold' },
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
  uploadBtn: { backgroundColor: C.primary, padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  uploadBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 15 },

  qrCardContainer: { backgroundColor: C.soft, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: C.border, width: '100%', alignItems: 'center', marginVertical: 6 },
  qrAvatarBox: { width: 55, height: 55, borderRadius: 27.5, backgroundColor: '#FFF', borderWidth: 1, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  qrGraphicBox: { padding: 10, backgroundColor: '#FFF', borderRadius: 8, marginTop: 10, alignItems: 'center', borderWidth: 1, borderColor: C.border, width: '100%' },
  qrRoleBadge: { backgroundColor: C.primary + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 10 }
});