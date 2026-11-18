import os
import re
import uuid
import secrets
import hmac
import hashlib
import smtplib
import io
import shutil
import subprocess
import time
import html as html_lib
import json
from email.message import EmailMessage
from functools import wraps
from datetime import datetime, date, timedelta, timezone
import mysql.connector
from mysql.connector import Error, pooling
from flask import Flask, request, jsonify, session, send_from_directory, redirect, g
from flask_cors import CORS
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'academic_library_secure_secret_key_2026')
CORS(app, supports_credentials=True)

app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=8)
app.config['MAX_CONTENT_LENGTH'] = 500* 1024 * 1024

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads')
os.makedirs(UPLOAD_DIR, exist_ok=True)
ALLOWED_EXTENSIONS = {'pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp', 'gif'}
MIME_TO_EXT = {
    'application/pdf': 'pdf', 'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
    'image/webp': 'webp', 'image/gif': 'gif',
}

# ---------------------------------------------------------------------------
# إعدادات قاعدة البيانات (يُفضّل استخدام مستخدم library_app بدل root)
# ---------------------------------------------------------------------------
DB_CONFIG = {
    'host': os.environ.get('DB_HOST', '127.0.0.1'),
    'user': os.environ.get('DB_USER', 'root'),
    'password': os.environ.get('DB_PASSWORD', ''),
    'database': os.environ.get('DB_NAME', 'AcademicLibrary'),
    'charset': 'utf8mb4'
}

# ---------------------------------------------------------------------------
# إعدادات الاستعارة والأمان
# ---------------------------------------------------------------------------
STAFF_ROLES = ('Admin', 'Librarian')
QR_PREFIX = 'ZNT-LIB:'          # بادئة رمز QR الخاص بالأعضاء
MAX_FAILED_LOGINS = 5
LOCK_MINUTES = 15
TOKEN_MAX_AGE = 8 * 3600
EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')

token_serializer = URLSafeTimedSerializer(app.secret_key, salt='library-auth-token')


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


_pool = None


def get_db_connection():
    global _pool
    try:
        if _pool is None:
            _pool = pooling.MySQLConnectionPool(pool_name='library_pool', pool_size=10, **DB_CONFIG)
        conn = _pool.get_connection()
        cur = conn.cursor()
        cur.execute("SET time_zone = '+00:00'")
        cur.close()
        return conn
    except Error as e:
        print(f"خطأ الاتصال بقاعدة البيانات: {e}")
        return None


def audit(cursor, user_id, action, entity=None, entity_id=None, details=None):
    """تسجيل العملية في سجل التدقيق ضمن نفس المعاملة."""
    try:
        cursor.execute(
            "INSERT INTO AuditLog (UserID, Action, EntityType, EntityID, Details, IPAddress) VALUES (%s,%s,%s,%s,%s,%s)",
            (user_id, action, entity, entity_id, (details or '')[:500], (request.remote_addr or '')[:64]))
    except Error as e:
        print(f"تعذر تسجيل سجل التدقيق: {e}")


def notify_user(cursor, user_id, title, body=None, entity=None, entity_id=None):
    """إشعار داخلي للطالب (يظهر في جرس الإشعارات)."""
    try:
        cursor.execute("INSERT INTO Notifications (UserID, Title, Body, EntityType, EntityID) VALUES (%s,%s,%s,%s,%s)",
                       (user_id, title[:200], (body or '')[:500], entity, entity_id))
    except Error as e:
        print(f"تعذر حفظ الإشعار: {e}")


def ensure_schema():
    """ترحيل خفيف للقواعد القديمة؛ مع مستخدم محدود الصلاحيات لا ينفذ أي تعديل إن كانت البنية مكتملة."""
    conn = get_db_connection()
    if not conn: return
    cur = conn.cursor()
    try:
        tables_ddl = {
            'Activities': """CREATE TABLE Activities (
                ActivityID INT AUTO_INCREMENT PRIMARY KEY,
                Title VARCHAR(255) NOT NULL,
                Description TEXT,
                ActivityDate TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB""",
            'GraduationProjects': """CREATE TABLE GraduationProjects (
                ProjectID INT AUTO_INCREMENT PRIMARY KEY,
                Title VARCHAR(255) NOT NULL,
                Department VARCHAR(150),
                Students VARCHAR(255),
                Supervisor VARCHAR(150),
                Year VARCHAR(30),
                pdf_url TEXT,
                image_url TEXT,
                UploadedBy INT NULL,
                IsApproved BOOLEAN DEFAULT FALSE
            ) ENGINE=InnoDB""",
            'BookDownloads': """CREATE TABLE BookDownloads (
                DownloadID INT AUTO_INCREMENT PRIMARY KEY,
                BookID INT NOT NULL,
                BookTitle VARCHAR(255),
                UserID INT NULL,
                DownloadedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_dl_user (UserID),
                INDEX idx_dl_book (BookID)
            ) ENGINE=InnoDB""",
            'AuditLog': """CREATE TABLE AuditLog (
                LogID BIGINT AUTO_INCREMENT PRIMARY KEY,
                UserID INT NULL,
                Action VARCHAR(60) NOT NULL,
                EntityType VARCHAR(40) NULL,
                EntityID INT NULL,
                Details VARCHAR(500) NULL,
                IPAddress VARCHAR(64) NULL,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_audit_user (UserID),
                INDEX idx_audit_action (Action)
            ) ENGINE=InnoDB""",
            'PasswordResets': """CREATE TABLE PasswordResets (
                ResetID INT AUTO_INCREMENT PRIMARY KEY,
                UserID INT NOT NULL,
                CodeHash VARCHAR(64) NOT NULL,
                ExpiresAt DATETIME NOT NULL,
                Attempts INT NOT NULL DEFAULT 0,
                Used BOOLEAN NOT NULL DEFAULT FALSE,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_reset_user (UserID)
            ) ENGINE=InnoDB""",
            'Notifications': """CREATE TABLE Notifications (
                NotificationID INT AUTO_INCREMENT PRIMARY KEY,
                UserID INT NOT NULL,
                Title VARCHAR(200) NOT NULL,
                Body VARCHAR(500) NULL,
                EntityType VARCHAR(40) NULL,
                EntityID INT NULL,
                IsRead BOOLEAN NOT NULL DEFAULT FALSE,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_notif_user (UserID, IsRead)
            ) ENGINE=InnoDB""",
            'BookRatings': """CREATE TABLE BookRatings (
                RatingID INT AUTO_INCREMENT PRIMARY KEY,
                BookID INT NOT NULL,
                UserID INT NOT NULL,
                Rating TINYINT NOT NULL,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_rating (BookID, UserID),
                INDEX idx_rating_book (BookID)
            ) ENGINE=InnoDB""",
            'Favorites': """CREATE TABLE Favorites (
                UserID INT NOT NULL,
                BookID INT NOT NULL,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (UserID, BookID)
            ) ENGINE=InnoDB""",
            'Settings': """CREATE TABLE Settings (
                SettingKey VARCHAR(60) PRIMARY KEY,
                SettingValue VARCHAR(255) NOT NULL
            ) ENGINE=InnoDB""",
            'Categories': """CREATE TABLE Categories (
                CategoryID INT AUTO_INCREMENT PRIMARY KEY,
                Name VARCHAR(150) NOT NULL UNIQUE,
                ImageUrl TEXT NULL,
                SortOrder INT NOT NULL DEFAULT 0,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB""",
            'StaffProfiles': """CREATE TABLE StaffProfiles (
                UserID INT PRIMARY KEY,
                JobTitle VARCHAR(120) NULL,
                Phone VARCHAR(30) NULL,
                Department VARCHAR(150) NULL,
                HiredAt DATE NULL,
                Notes VARCHAR(500) NULL,
                UpdatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                CONSTRAINT fk_staff_user FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE CASCADE
            ) ENGINE=InnoDB""",
            'LibraryProfile': """CREATE TABLE LibraryProfile (
                ProfileID TINYINT PRIMARY KEY,
                LibraryTitle VARCHAR(255) NOT NULL DEFAULT 'مكتبة جامعة الزنتان',
                HeroSubtitle VARCHAR(500) NULL,
                UniversityAbout TEXT NULL,
                LibraryAbout TEXT NULL,
                Mission TEXT NULL,
                Vision TEXT NULL,
                WebsiteUrl VARCHAR(500) NULL,
                UpdatedBy INT NULL,
                UpdatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB""",
            'RolePermissions': """CREATE TABLE RolePermissions (
                RoleID INT NOT NULL,
                PermKey VARCHAR(60) NOT NULL,
                Allowed BOOLEAN NOT NULL DEFAULT TRUE,
                PRIMARY KEY (RoleID, PermKey),
                CONSTRAINT fk_roleperm_role FOREIGN KEY (RoleID) REFERENCES Roles(RoleID) ON DELETE CASCADE
            ) ENGINE=InnoDB""",
            'ActivityParticipation': """CREATE TABLE ActivityParticipation (
                ParticipationID INT AUTO_INCREMENT PRIMARY KEY,
                ActivityID INT NULL,
                UserID INT NOT NULL,
                FullName VARCHAR(150) NOT NULL,
                Email VARCHAR(255) NULL,
                Talent VARCHAR(200) NULL,
                Participation TEXT NULL,
                ImageUrl TEXT NULL,
                Status VARCHAR(20) NOT NULL DEFAULT 'Pending',
                ReviewedBy INT NULL,
                ReviewedAt DATETIME NULL,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_part_user (UserID),
                INDEX idx_part_status (Status),
                INDEX idx_part_activity (ActivityID)
            ) ENGINE=InnoDB""",
        }
        cur.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=%s", (DB_CONFIG['database'],))
        existing_tables = {r[0].lower() for r in cur.fetchall()}
        for name, ddl in tables_ddl.items():
            if name.lower() not in existing_tables:
                cur.execute(ddl)

        needed = {
            'Books': {
                'Author': 'VARCHAR(150)', 'Department': 'VARCHAR(150)',
                'PublicationYear': 'SMALLINT', 'PublicationDate': 'DATE NULL', 'DownloadsCount': 'INT DEFAULT 0',
                'pdf_url': 'TEXT', 'image_url': 'TEXT', 'UploadedBy': 'INT NULL', 'IsApproved': 'BOOLEAN DEFAULT TRUE',
                'CategoryID': 'INT NULL', 'IsAvailable': 'BOOLEAN NOT NULL DEFAULT TRUE', 'UnavailableNote': 'VARCHAR(255) NULL',
            },
            'GraduationProjects': {
                'Department': 'VARCHAR(150)', 'Students': 'VARCHAR(255)', 'Supervisor': 'VARCHAR(150)',
                'Year': 'VARCHAR(30)', 'pdf_url': 'TEXT', 'image_url': 'TEXT', 'UploadedBy': 'INT NULL',
                'IsApproved': 'BOOLEAN DEFAULT FALSE',
            },
            'Activities': {'ImageUrl': 'TEXT', 'Department': 'VARCHAR(150)'},
            'Users': {
                'FailedLogins': 'INT NOT NULL DEFAULT 0', 'LockedUntil': 'DATETIME NULL', 'LastLoginAt': 'DATETIME NULL',
                'QrToken': 'VARCHAR(64) NULL', 'AvatarUrl': 'TEXT NULL',
            },
        }
        for table, cols in needed.items():
            cur.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=%s AND TABLE_NAME=%s",
                        (DB_CONFIG['database'], table))
            existing = {r[0].lower() for r in cur.fetchall()}
            for col, ddl in cols.items():
                if col.lower() not in existing:
                    cur.execute(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}")
        cur.execute("INSERT IGNORE INTO LibraryProfile (ProfileID) VALUES (1)")
        conn.commit()
    except Error as e:
        print(f"تعذر تحديث بنية القاعدة (تأكد من تشغيل schema.sql أو صلاحيات المستخدم): {e}")
    finally:
        cur.close(); conn.close()


def seed_permissions():
    """يملأ جدول الصلاحيات لأمين المكتبة بالقيم الافتراضية إن كان فارغاً."""
    conn = get_db_connection()
    if not conn: return
    cur = conn.cursor()
    try:
        cur.execute("SELECT RoleID FROM Roles WHERE RoleName='Librarian'")
        role = cur.fetchone()
        if not role: return
        cur.execute("SELECT COUNT(*) FROM RolePermissions WHERE RoleID=%s", (role[0],))
        if cur.fetchone()[0] == 0:
            for key, _ in PERMISSION_CATALOG:
                cur.execute("INSERT INTO RolePermissions (RoleID, PermKey, Allowed) VALUES (%s,%s,%s)",
                            (role[0], key, 1 if key in DEFAULT_LIBRARIAN_PERMS else 0))
            conn.commit()
    except Error as e:
        print(f"تعذر تهيئة الصلاحيات: {e}")
    finally:
        cur.close(); conn.close()


def ensure_admin():
    """ينشئ حساب المدير الأول إن لم يوجد أي مدير (من متغيرات البيئة)."""
    conn = get_db_connection()
    if not conn: return
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute("SELECT 1 FROM Users u JOIN Roles r ON r.RoleID=u.RoleID WHERE r.RoleName='Admin' LIMIT 1")
        if cur.fetchone():
            return
        cur.execute("SELECT RoleID FROM Roles WHERE RoleName='Admin'")
        role = cur.fetchone()
        if not role:
            return
        email = os.environ.get('ADMIN_EMAIL', 'admin@zentan.edu.ly')
        password = os.environ.get('ADMIN_PASSWORD') or secrets.token_urlsafe(10)
        cur.execute("INSERT INTO Users (Username, PasswordHash, Email, RoleID, QrToken) VALUES (%s,%s,%s,%s,%s)",
                    ('مدير النظام', generate_password_hash(password), email, role['RoleID'], new_qr_token()))
        conn.commit()
        print("=" * 60)
        print(f"تم إنشاء حساب المدير الأول  البريد: {email}  كلمة المرور: {password}")
        print("غيّر كلمة المرور بعد أول دخول.")
        print("=" * 60)
    except Error as e:
        print(f"تعذر إنشاء حساب المدير: {e}")
    finally:
        cur.close(); conn.close()


def new_qr_token():
    return secrets.token_urlsafe(18)


def backfill_qr_tokens():
    """يولّد رمز QR لكل حساب قديم لا يملك رمزاً."""
    conn = get_db_connection()
    if not conn: return
    cur = conn.cursor()
    try:
        cur.execute("SELECT UserID FROM Users WHERE QrToken IS NULL OR QrToken = ''")
        for (uid,) in cur.fetchall():
            cur.execute("UPDATE Users SET QrToken=%s WHERE UserID=%s", (new_qr_token(), uid))
        conn.commit()
    except Error as e:
        print(f"تعذر توليد رموز QR للحسابات القديمة: {e}")
    finally:
        cur.close(); conn.close()


def to_int(value, default):
    try: return int(value)
    except (TypeError, ValueError): return default


def serialize(rows):
    """تحويل التواريخ إلى نصوص قياسية (التواريخ DATE بدون وقت، والأوقات UTC)."""
    out = []
    for r in rows:
        d = {}
        for k, v in r.items():
            if isinstance(v, datetime): d[k] = v.isoformat() + 'Z'
            elif isinstance(v, date): d[k] = v.isoformat()
            else: d[k] = v
        out.append(d)
    return out


# ---------------------------------------------------------------------------
# المصادقة والصلاحيات (توكن موقّع + فحص الدور من القاعدة في كل طلب)
# ---------------------------------------------------------------------------
def make_token(user_id, role):
    return token_serializer.dumps({'uid': user_id, 'role': role})


def get_request_user():
    """يعيد المستخدم الحالي من التوكن (Authorization: Bearer ... أو ?token=...) أو None."""
    if hasattr(g, '_auth_user'):
        return g._auth_user
    g._auth_user = None
    auth = request.headers.get('Authorization', '')
    token = auth[7:].strip() if auth.lower().startswith('bearer ') else request.args.get('token')
    if not token:
        return None
    try:
        payload = token_serializer.loads(token, max_age=TOKEN_MAX_AGE)
    except (BadSignature, SignatureExpired):
        return None
    conn = get_db_connection()
    if not conn:
        return None
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute('''SELECT u.UserID, u.Username, u.Email, u.AvatarUrl, u.IsActive, r.RoleName
                       FROM Users u JOIN Roles r ON r.RoleID = u.RoleID WHERE u.UserID = %s''', (payload.get('uid'),))
        u = cur.fetchone()
        if u and u['IsActive']:
            g._auth_user = {'id': u['UserID'], 'name': u['Username'], 'email': u['Email'], 'role': u['RoleName'], 'avatar_url': u.get('AvatarUrl')}
    except Error:
        pass
    finally:
        cur.close(); conn.close()
    return g._auth_user


def require_auth(*roles):
    """يتطلب تسجيل دخول، ويقيّد الدور إن حُدّدت أدوار."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_request_user()
            if not user:
                return jsonify({"error": "يلزم تسجيل الدخول"}), 401
            if roles and user['role'] not in roles:
                return jsonify({"error": "ليست لديك صلاحية لتنفيذ هذا الإجراء"}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def is_staff(user):
    return bool(user) and user['role'] in STAFF_ROLES


# ---------------------------------------------------------------------------
# صلاحيات الموظف (أمين المكتبة): المدير يتحكم بها من لوحته، والمدير يملك كل شيء دائماً.
# ما لا يظهر هنا (عرض الطلبة والموظفين وبطاقات QR والتنزيلات وسجل التدقيق والإعدادات) للمدير فقط.
# ---------------------------------------------------------------------------
PERMISSION_CATALOG = [
    ('books.add',            'إضافة كتاب'),
    ('books.edit',           'تعديل الكتب (ومنها توليد الأغلفة)'),
    ('projects.add',         'إضافة مشروع تخرج'),
    ('projects.edit',        'تعديل مشاريع التخرج'),
    ('activities.manage',    'إضافة الأنشطة وحذفها'),
    ('categories.manage',    'إدارة أقسام الكتب'),
    ('uploads.approve',      'قبول ما يرفعه الطلبة (كتب ومشاريع)'),
    ('participation.review', 'مراجعة طلبات المشاركة في الأنشطة'),
    ('items.delete',         'حذف الكتب والمشاريع'),
    ('reports.books',        'الإحصائيات وتقرير الكتب'),
]
PERMISSION_KEYS = {k for k, _ in PERMISSION_CATALOG}
DEFAULT_LIBRARIAN_PERMS = {
    'books.add', 'books.edit', 'projects.add', 'projects.edit', 'activities.manage',
    'categories.manage', 'uploads.approve', 'participation.review', 'reports.books',
}
_perm_cache = {'t': 0.0, 'data': {}}


def role_permissions(role):
    """مجموعة صلاحيات الدور (مخزّنة 30 ثانية). المدير: الكل. الطالب: لا شيء."""
    if role == 'Admin':
        return set(PERMISSION_KEYS)
    if role != 'Librarian':
        return set()
    if time.time() - _perm_cache['t'] < 30 and role in _perm_cache['data']:
        return _perm_cache['data'][role]
    perms = None
    conn = get_db_connection()
    if conn:
        cur = conn.cursor()
        try:
            cur.execute('''SELECT rp.PermKey, rp.Allowed FROM RolePermissions rp
                           JOIN Roles r ON r.RoleID = rp.RoleID WHERE r.RoleName = %s''', (role,))
            rows = cur.fetchall()
            if rows:
                perms = {k for k, allowed in rows if allowed and k in PERMISSION_KEYS}
        except Error:
            perms = None
        finally:
            cur.close(); conn.close()
    if perms is None:
        perms = set(DEFAULT_LIBRARIAN_PERMS)
    _perm_cache['t'] = time.time()
    _perm_cache['data'][role] = perms
    return perms


def has_perm(user, key):
    return bool(user) and key in role_permissions(user['role'])


def require_perm(key):
    """يتطلب تسجيل دخول + امتلاك الصلاحية (المدير يمر دائماً)."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_request_user()
            if not user:
                return jsonify({"error": "يلزم تسجيل الدخول"}), 401
            if not has_perm(user, key):
                return jsonify({"error": "ليست لديك صلاحية لتنفيذ هذا الإجراء"}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


# ---------------------------------------------------------------------------
# غلاف الكتاب: تصدير أول صفحة من ملف PDF كصورة (مثل مكتبة نور)
# ---------------------------------------------------------------------------
def local_pdf_path(url):
    """يحوّل رابط /uploads/x.pdf إلى مسار الملف داخل مجلد الرفع (اسم الملف فقط لمنع الخروج من المجلد)."""
    name = os.path.basename(str(url or '').strip().replace('\\', '/').split('?')[0])
    if not name.lower().endswith('.pdf'):
        return None
    path = os.path.join(UPLOAD_DIR, name)
    return path if os.path.isfile(path) else None


def make_pdf_cover(pdf_path):
    """يصدّر الصفحة الأولى من PDF إلى JPG داخل uploads ويعيد رابطه، أو None إن تعذّر.
    يستخدم PyMuPDF (pip install pymupdf)، وإن لم يتوفر يجرّب pdftoppm من حزمة poppler."""
    base = os.path.splitext(os.path.basename(pdf_path))[0]
    out_name = f"{base}_cover.jpg"
    out_path = os.path.join(UPLOAD_DIR, out_name)
    if os.path.isfile(out_path) and os.path.getsize(out_path) > 0:
        return f"/uploads/{out_name}"
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(pdf_path)
        try:
            if doc.page_count == 0:
                return None
            page = doc.load_page(0)
            zoom = min(2.5, 900.0 / max(page.rect.width, 1.0))
            pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
            with open(out_path, 'wb') as fh:
                fh.write(pix.tobytes('jpeg'))
        finally:
            doc.close()
        return f"/uploads/{out_name}" if os.path.getsize(out_path) > 0 else None
    except ImportError:
        pass
    except Exception as e:
        print(f"تعذر تصدير الغلاف بـ PyMuPDF: {e}")
    exe = shutil.which('pdftoppm')
    if exe:
        try:
            subprocess.run([exe, '-jpeg', '-r', '110', '-f', '1', '-l', '1', '-singlefile', pdf_path,
                            os.path.join(UPLOAD_DIR, f"{base}_cover")],
                           check=True, timeout=60, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if os.path.isfile(out_path) and os.path.getsize(out_path) > 0:
                return f"/uploads/{out_name}"
        except Exception as e:
            print(f"تعذر تصدير الغلاف بـ pdftoppm: {e}")
    else:
        print("لا يمكن توليد الأغلفة: ثبّت PyMuPDF بالأمر  pip install pymupdf")
    return None


def cover_for_pdf_url(pdf_url):
    path = local_pdf_path(pdf_url)
    return make_pdf_cover(path) if path else None


@app.after_request
def security_headers(resp):
    resp.headers['X-Content-Type-Options'] = 'nosniff'
    resp.headers['Referrer-Policy'] = 'no-referrer'
    return resp


# ---------------------------------------------------------------------------
# الكتب
# ---------------------------------------------------------------------------
BOOK_SELECT = '''
    SELECT b.BookID AS id, b.ISBN, b.Title, b.Author, b.Department, b.PublicationYear, b.PublicationDate,
           b.pdf_url, b.image_url, b.IsApproved, b.DownloadsCount, b.UploadedBy AS uploaded_by,
           b.CategoryID AS category_id, c.Name AS CategoryName,
           b.IsAvailable AS is_available, b.UnavailableNote AS unavailable_note,
           (SELECT ROUND(AVG(r.Rating), 1) FROM BookRatings r WHERE r.BookID = b.BookID) AS avg_rating,
           (SELECT COUNT(*) FROM BookRatings r WHERE r.BookID = b.BookID) AS ratings_count
    FROM Books b LEFT JOIN Categories c ON c.CategoryID = b.CategoryID
'''


def decorate_books(rows):
    for b in rows:
        b['is_available'] = bool(b.get('is_available', 1))
        b['HasPdf'] = bool((b.get('pdf_url') or '').strip()) and b['is_available']
    return rows


# ---------------------------------------------------------------------------
# الحسابات
# ---------------------------------------------------------------------------
@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    username = (data.get('name') or data.get('username') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    if not email or not password:
        return jsonify({"error": "يرجى إدخال البريد وكلمة المرور"}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "صيغة البريد الإلكتروني غير صحيحة"}), 400
    if len(password) < 8:
        return jsonify({"error": "كلمة المرور يجب ألا تقل عن 8 أحرف"}), 400
    if not username:
        username = email.split('@')[0]

    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT UserID FROM Users WHERE Email = %s", (email,))
        if cursor.fetchone():
            return jsonify({"error": "البريد مسجل مسبقاً"}), 400

        # التسجيل العام ينشئ حساب طالب فقط؛ لا يُقبل الدور من العميل
        cursor.execute("SELECT RoleID FROM Roles WHERE RoleName = 'Student'")
        role_res = cursor.fetchone()
        role_id = role_res['RoleID'] if role_res else 3

        cursor.execute("INSERT INTO Users (Username, PasswordHash, Email, RoleID, QrToken) VALUES (%s,%s,%s,%s,%s)",
                       (username, generate_password_hash(password), email, role_id, new_qr_token()))
        audit(cursor, cursor.lastrowid, 'REGISTER', 'User', cursor.lastrowid, email)
        conn.commit()
        return jsonify({"message": "تم إنشاء الحساب بنجاح"}), 201
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute('''
            SELECT u.UserID, u.Username, u.Email, u.AvatarUrl, u.PasswordHash, u.IsActive, u.FailedLogins, u.LockedUntil, r.RoleName
            FROM Users u JOIN Roles r ON u.RoleID = r.RoleID WHERE u.Email = %s
        ''', (email,))
        user = cursor.fetchone()
        bad = jsonify({"error": "البريد أو كلمة المرور غير صحيحة"}), 401

        if not user:
            return bad
        if user['LockedUntil'] and user['LockedUntil'] > utcnow():
            return jsonify({"error": "تم تجميد الحساب مؤقتاً بسبب محاولات خاطئة، حاول بعد قليل"}), 429
        if not user['IsActive']:
            return jsonify({"error": "هذا الحساب معطّل، راجع إدارة المكتبة"}), 403

        if not check_password_hash(user['PasswordHash'], password):
            fails = (user['FailedLogins'] or 0) + 1
            if fails >= MAX_FAILED_LOGINS:
                cursor.execute("UPDATE Users SET FailedLogins = 0, LockedUntil = %s WHERE UserID = %s",
                               (utcnow() + timedelta(minutes=LOCK_MINUTES), user['UserID']))
                audit(cursor, user['UserID'], 'LOGIN_LOCKED', 'User', user['UserID'])
            else:
                cursor.execute("UPDATE Users SET FailedLogins = %s WHERE UserID = %s", (fails, user['UserID']))
            conn.commit()
            return bad

        cursor.execute("UPDATE Users SET FailedLogins = 0, LockedUntil = NULL, LastLoginAt = %s WHERE UserID = %s",
                       (utcnow(), user['UserID']))
        audit(cursor, user['UserID'], 'LOGIN', 'User', user['UserID'])
        conn.commit()

        session.permanent = True
        session['user_id'] = user['UserID']
        session['role'] = user['RoleName']
        return jsonify({
            "message": "Login successful",
            "user": {
                "id": user['UserID'],
                "name": user['Username'],
                "email": user['Email'],
                "role": user['RoleName'],
                "avatar_url": user.get('AvatarUrl'),
                "token": make_token(user['UserID'], user['RoleName'])
            }
        }), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/me/profile', methods=['PUT'])
@require_auth()
def update_my_profile():
    data = request.get_json() or {}
    avatar = data.get('avatar_url')
    if avatar is not None:
        avatar = str(avatar).strip()
        if avatar and not (avatar.startswith('/uploads/') or avatar.startswith('uploads/') or avatar.startswith('http://') or avatar.startswith('https://')):
            return jsonify({"error": "رابط الصورة غير صالح"}), 400
        if len(avatar) > 2000:
            return jsonify({"error": "رابط الصورة طويل جداً"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("UPDATE Users SET AvatarUrl=%s WHERE UserID=%s", (avatar or None, get_request_user()['id']))
        audit(cur, get_request_user()['id'], 'UPDATE_AVATAR', 'User', get_request_user()['id'])
        conn.commit()
        return jsonify({"message": "تم حفظ الصورة الشخصية", "avatar_url": avatar or None}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/public/library-profile', methods=['GET'])
def public_library_profile():
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("SELECT LibraryTitle AS library_title, HeroSubtitle AS hero_subtitle, UniversityAbout AS university_about, LibraryAbout AS library_about, Mission AS mission, Vision AS vision, WebsiteUrl AS website_url FROM LibraryProfile WHERE ProfileID=1")
        return jsonify(cur.fetchone() or {}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/library-profile', methods=['PUT'])
@require_auth('Admin')
def update_library_profile():
    data = request.get_json() or {}
    fields = {
        'library_title': str(data.get('library_title') or 'مكتبة جامعة الزنتان').strip()[:255],
        'hero_subtitle': str(data.get('hero_subtitle') or '').strip()[:500],
        'university_about': str(data.get('university_about') or '').strip(),
        'library_about': str(data.get('library_about') or '').strip(),
        'mission': str(data.get('mission') or '').strip(),
        'vision': str(data.get('vision') or '').strip(),
        'website_url': str(data.get('website_url') or 'https://uoz.edu.ly').strip()[:500],
    }
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("INSERT INTO LibraryProfile (ProfileID, LibraryTitle, HeroSubtitle, UniversityAbout, LibraryAbout, Mission, Vision, WebsiteUrl, UpdatedBy) VALUES (1,%s,%s,%s,%s,%s,%s,%s,%s) ON DUPLICATE KEY UPDATE LibraryTitle=VALUES(LibraryTitle), HeroSubtitle=VALUES(HeroSubtitle), UniversityAbout=VALUES(UniversityAbout), LibraryAbout=VALUES(LibraryAbout), Mission=VALUES(Mission), Vision=VALUES(Vision), WebsiteUrl=VALUES(WebsiteUrl), UpdatedBy=VALUES(UpdatedBy)",
                    (fields['library_title'], fields['hero_subtitle'], fields['university_about'], fields['library_about'], fields['mission'], fields['vision'], fields['website_url'], get_request_user()['id']))
        audit(cur, get_request_user()['id'], 'EDIT_LIBRARY_PROFILE', 'LibraryProfile', 1)
        conn.commit()
        return jsonify({"message": "تم تحديث واجهة الضيف والتعريف بالمكتبة"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()

# ---------------------------------------------------------------------------
# التحقق بالبريد (كود من 6 أرقام) لتغيير/استعادة كلمة المرور
# ---------------------------------------------------------------------------
RESET_TTL_MIN = 10
RESET_MAX_ATTEMPTS = 5
RESET_COOLDOWN_SEC = 60


def code_hash(user_id, code):
    return hmac.new(app.secret_key.encode(), f"{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def send_email(to, subject, body):
    """يرسل عبر SMTP إن كانت المتغيرات مضبوطة (SMTP_HOST/PORT/USER/PASSWORD/FROM)، وإلا يطبع الرسالة في الطرفية (وضع التطوير)."""
    host = os.environ.get('SMTP_HOST')
    if not host:
        print(f"[DEV-EMAIL] إلى: {to} | {subject} | {body}")
        return False
    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = os.environ.get('SMTP_FROM') or os.environ.get('SMTP_USER', '')
    msg['To'] = to
    msg.set_content(body)
    port = to_int(os.environ.get('SMTP_PORT'), 587)
    user, pwd = os.environ.get('SMTP_USER'), os.environ.get('SMTP_PASSWORD')
    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=15) as srv:
                if user: srv.login(user, pwd or '')
                srv.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as srv:
                srv.starttls()
                if user: srv.login(user, pwd or '')
                srv.send_message(msg)
        return True
    except Exception as e:
        print(f"تعذر إرسال البريد: {e}")
        return False


def issue_reset_code(conn, cursor, user_row):
    """ينشئ كوداً جديداً ويرسله. يعيد 'wait' أو True/False بحسب نجاح الإرسال."""
    cursor.execute("SELECT CreatedAt FROM PasswordResets WHERE UserID=%s ORDER BY ResetID DESC LIMIT 1", (user_row['UserID'],))
    last = cursor.fetchone()
    if last and last['CreatedAt'] and (utcnow() - last['CreatedAt']).total_seconds() < RESET_COOLDOWN_SEC:
        return 'wait'
    code = f"{secrets.randbelow(10**6):06d}"
    cursor.execute("UPDATE PasswordResets SET Used=1 WHERE UserID=%s AND Used=0", (user_row['UserID'],))
    cursor.execute("INSERT INTO PasswordResets (UserID, CodeHash, ExpiresAt) VALUES (%s,%s,%s)",
                   (user_row['UserID'], code_hash(user_row['UserID'], code), utcnow() + timedelta(minutes=RESET_TTL_MIN)))
    audit(cursor, user_row['UserID'], 'PASSWORD_CODE_REQUEST', 'User', user_row['UserID'])
    conn.commit()
    return send_email(user_row['Email'], 'كود التحقق - مكتبة جامعة الزنتان',
                      f"كود التحقق الخاص بك: {code}\nصالح لمدة {RESET_TTL_MIN} دقائق. إن لم تطلبه فتجاهل هذه الرسالة.")


def consume_reset_code(conn, cursor, user_id, code):
    cursor.execute("SELECT ResetID, CodeHash, ExpiresAt, Attempts FROM PasswordResets WHERE UserID=%s AND Used=0 ORDER BY ResetID DESC LIMIT 1 FOR UPDATE", (user_id,))
    row = cursor.fetchone()
    if not row or row['ExpiresAt'] < utcnow() or row['Attempts'] >= RESET_MAX_ATTEMPTS:
        return False
    if not hmac.compare_digest(row['CodeHash'], code_hash(user_id, (code or '').strip())):
        cursor.execute("UPDATE PasswordResets SET Attempts = Attempts + 1 WHERE ResetID=%s", (row['ResetID'],))
        conn.commit()
        return False
    cursor.execute("UPDATE PasswordResets SET Used=1 WHERE ResetID=%s", (row['ResetID'],))
    return True


@app.route('/api/password/request-code', methods=['POST'])
def password_request_code():
    me = get_request_user()
    data = request.get_json() or {}
    email = me['email'] if me else (data.get('email') or '').strip().lower()
    generic = jsonify({"message": "إن كان البريد مسجلاً لدينا فقد أُرسل إليه كود التحقق (صالح 10 دقائق)"}), 200
    if not EMAIL_RE.match(email or ''):
        return generic
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT UserID, Email FROM Users WHERE Email=%s AND IsActive=1", (email,))
        u = cursor.fetchone()
        if not u:
            return generic
        res = issue_reset_code(conn, cursor, u)
        if res == 'wait':
            return jsonify({"error": f"انتظر {RESET_COOLDOWN_SEC} ثانية قبل طلب كود جديد"}), 429
        if me and not res:
            return jsonify({"error": "تعذر إرسال البريد حالياً، تواصل مع إدارة المكتبة"}), 502
        return generic
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


def _apply_new_password(conn, cursor, user_id, new_password):
    cursor.execute("UPDATE Users SET PasswordHash=%s, FailedLogins=0, LockedUntil=NULL WHERE UserID=%s",
                   (generate_password_hash(new_password), user_id))
    audit(cursor, user_id, 'CHANGE_PASSWORD', 'User', user_id)
    conn.commit()


@app.route('/api/users/change-password', methods=['PUT'])
@require_auth()
def change_password():
    """تغيير كلمة المرور للمستخدم المسجّل: يتطلب كود التحقق المرسل إلى بريده."""
    data = request.get_json() or {}
    me = get_request_user()
    new_password = data.get('new_password') or ''
    code = data.get('code') or ''
    if len(new_password) < 8:
        return jsonify({"error": "كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف"}), 400
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        if not consume_reset_code(conn, cursor, me['id'], code):
            return jsonify({"error": "كود التحقق غير صحيح أو منتهي"}), 400
        _apply_new_password(conn, cursor, me['id'], new_password)
        return jsonify({"message": "تم تغيير كلمة المرور بنجاح"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/password/reset', methods=['POST'])
def password_reset():
    """استعادة كلمة المرور (نسيت كلمة المرور) بالبريد + الكود."""
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    new_password = data.get('new_password') or ''
    if len(new_password) < 8:
        return jsonify({"error": "كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف"}), 400
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT UserID FROM Users WHERE Email=%s AND IsActive=1", (email,))
        u = cursor.fetchone()
        if not u or not consume_reset_code(conn, cursor, u['UserID'], data.get('code')):
            return jsonify({"error": "كود التحقق غير صحيح أو منتهي"}), 400
        _apply_new_password(conn, cursor, u['UserID'], new_password)
        return jsonify({"message": "تم تحديث كلمة المرور، يمكنك تسجيل الدخول"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# الإعدادات + رصيد "كتاب مقابل كتاب" (شرط اختياري يفعّله المدير)
# ---------------------------------------------------------------------------
SETTING_UPLOAD_RULE = 'require_upload_for_download'


def get_setting(cursor, key, default='0'):
    try:
        cursor.execute("SELECT SettingValue FROM Settings WHERE SettingKey=%s", (key,))
        r = cursor.fetchone()
        if r:
            return r['SettingValue'] if isinstance(r, dict) else r[0]
    except Error:
        pass
    return default


def credits_for(cursor, user_id):
    """الرصيد = عدد الكتب المعتمدة التي رفعها الطالب - عدد الكتب المختلفة التي نزّلها (بخلاف كتبه)."""
    cursor.execute("SELECT COUNT(*) AS n FROM Books WHERE UploadedBy=%s AND IsApproved=1", (user_id,))
    uploaded = cursor.fetchone()['n']
    cursor.execute("SELECT COUNT(DISTINCT d.BookID) AS n FROM BookDownloads d "
                   "LEFT JOIN Books b ON b.BookID = d.BookID "
                   "WHERE d.UserID=%s AND (b.UploadedBy IS NULL OR b.UploadedBy <> %s)", (user_id, user_id))
    downloaded = cursor.fetchone()['n']
    return uploaded, downloaded


@app.route('/api/settings', methods=['GET'])
def public_settings():
    conn = get_db_connection()
    if not conn: return jsonify({"require_upload_for_download": False}), 200
    cursor = conn.cursor(dictionary=True)
    try:
        return jsonify({"require_upload_for_download": get_setting(cursor, SETTING_UPLOAD_RULE) == '1'}), 200
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/settings', methods=['PUT'])
@require_auth('Admin')
def admin_settings():
    on = '1' if (request.get_json() or {}).get('require_upload_for_download') else '0'
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("INSERT INTO Settings (SettingKey, SettingValue) VALUES (%s,%s) ON DUPLICATE KEY UPDATE SettingValue=VALUES(SettingValue)",
                       (SETTING_UPLOAD_RULE, on))
        audit(cursor, get_request_user()['id'], 'SETTING', 'Settings', None, f"{SETTING_UPLOAD_RULE}={on}")
        conn.commit()
        return jsonify({"require_upload_for_download": on == '1'}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/me/credits', methods=['GET'])
@require_auth()
def my_credits():
    me = get_request_user()
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        required = get_setting(cursor, SETTING_UPLOAD_RULE) == '1' and not is_staff(me)
        up, down = credits_for(cursor, me['id'])
        return jsonify({"required": required, "uploaded": up, "downloaded": down, "remaining": max(up - down, 0)}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({"message": "تم تسجيل الخروج"}), 200


@app.route('/api/admin/users', methods=['POST'])
@require_auth('Admin')
def admin_create_user():
    """يسمح للمدير فقط بإنشاء حسابات الموظفين (أمين مكتبة / مدير)."""
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    name = (data.get('name') or '').strip() or email.split('@')[0]
    role_name = data.get('role', 'Librarian')
    if role_name not in ('Admin', 'Librarian', 'Student'):
        return jsonify({"error": "دور غير صالح"}), 400
    if not EMAIL_RE.match(email) or len(password) < 8:
        return jsonify({"error": "بريد صحيح وكلمة مرور (8 أحرف على الأقل) مطلوبان"}), 400

    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT UserID FROM Users WHERE Email = %s", (email,))
        if cursor.fetchone():
            return jsonify({"error": "البريد مسجل مسبقاً"}), 400
        cursor.execute("SELECT RoleID FROM Roles WHERE RoleName = %s", (role_name,))
        role = cursor.fetchone()
        cursor.execute("INSERT INTO Users (Username, PasswordHash, Email, RoleID, QrToken) VALUES (%s,%s,%s,%s,%s)",
                       (name, generate_password_hash(password), email, role['RoleID'], new_qr_token()))
        new_id = cursor.lastrowid
        if role_name != 'Student':
            cursor.execute("INSERT INTO StaffProfiles (UserID, JobTitle, Phone, Department) VALUES (%s,%s,%s,%s)",
                           (new_id, (data.get('job_title') or '').strip()[:120] or None,
                            (data.get('phone') or '').strip()[:30] or None,
                            (data.get('department') or '').strip()[:150] or None))
        audit(cursor, get_request_user()['id'], 'CREATE_USER', 'User', new_id, f"{email} / {role_name}")
        conn.commit()
        return jsonify({"message": "تم إنشاء الحساب"}), 201
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# الملفات
# ---------------------------------------------------------------------------
@app.route('/api/upload', methods=['POST'])
@require_auth()
def upload_file():
    f = request.files.get('file')
    if not f or not f.filename:
        return jsonify({"error": "لم يتم إرسال أي ملف"}), 400
    original_name = (f.filename or '').replace('\\', '/').rsplit('/', 1)[-1]
    ext = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else ''
    mime = (f.mimetype or '').split(';', 1)[0].strip().lower()
    if ext not in ALLOWED_EXTENSIONS:
        ext = MIME_TO_EXT.get(mime, '')
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({"error": "نوع الملف غير مسموح. الصيغ المدعومة: PDF, DOC, DOCX, JPG, PNG, WEBP, GIF"}), 400
    saved_name = f"{uuid.uuid4().hex}.{ext}"
    save_path = os.path.join(UPLOAD_DIR, saved_name)
    try:
        f.save(save_path)
        if not os.path.isfile(save_path) or os.path.getsize(save_path) == 0:
            if os.path.exists(save_path): os.remove(save_path)
            return jsonify({"error": "وصل ملف فارغ إلى الخادم. أعد اختيار الملف وحاول مرة أخرى."}), 400
    except OSError:
        return jsonify({"error": "تعذر حفظ الملف على الخادم. تحقق من صلاحيات مجلد uploads ومساحة القرص."}), 500
    result = {"url": f"/uploads/{saved_name}", "filename": saved_name}
    if ext == 'pdf':
        result["cover_url"] = make_pdf_cover(save_path)   # صورة أول صفحة (قد تكون None إن لم تتوفر الأداة)
    return jsonify(result), 201


@app.route('/uploads/<path:filename>', methods=['GET'])
def serve_upload(filename):
    # الصور عامة؛ ملفات الكتب (PDF/DOC) لا تُخدَم إلا بعد تسجيل الدخول وتطبيق شرط "كتاب مقابل كتاب" وحالة التوفر
    if filename.lower().endswith(('.pdf', '.doc', '.docx')):
        user = get_request_user()
        if not user:
            return jsonify({"error": "يلزم تسجيل الدخول لفتح الملف", "code": "AUTH_REQUIRED"}), 401
        if not is_staff(user):
            conn = get_db_connection()
            if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
            cur = conn.cursor(dictionary=True)
            try:
                cur.execute("SELECT BookID FROM Books WHERE IsApproved=1 AND pdf_url LIKE %s LIMIT 1",
                            ('%' + os.path.basename(filename),))
                row = cur.fetchone()
                if row:
                    denial = book_download_denial(cur, row['BookID'], user)
                    if denial:
                        return jsonify({"error": denial, "code": "UPLOAD_REQUIRED"}), 403
            except Error as e:
                return jsonify({"error": str(e)}), 500
            finally:
                cur.close(); conn.close()
    return send_from_directory(UPLOAD_DIR, filename)


def log_download(cursor, book_id, title, user):
    """يسجّل تنزيل/قراءة الطالب فقط (لا يُحتسب تصفح الموظفين)."""
    if is_staff(user):
        return
    cursor.execute("UPDATE Books SET DownloadsCount = DownloadsCount + 1 WHERE BookID = %s", (book_id,))
    cursor.execute("INSERT INTO BookDownloads (BookID, BookTitle, UserID) VALUES (%s,%s,%s)",
                   (book_id, title, user['id'] if user else None))


def book_download_denial(cursor, book_id, user):
    """يعيد رسالة المنع إن كان شرط كتاب مقابل كتاب مفعّلاً ولم يملك الطالب رصيداً."""
    if not user:
        return 'يلزم تسجيل الدخول لقراءة أو تنزيل هذا الكتاب'
    if is_staff(user):
        return None
    cursor.execute('SELECT UploadedBy, IsAvailable, UnavailableNote FROM Books WHERE BookID=%s', (book_id,))
    owner_row = cursor.fetchone()
    if owner_row and owner_row.get('IsAvailable') is not None and not owner_row['IsAvailable']:
        return 'هذا الكتاب غير متاح حالياً' + (f": {owner_row['UnavailableNote']}" if owner_row.get('UnavailableNote') else '')
    if get_setting(cursor, SETTING_UPLOAD_RULE) != '1':
        return None
    owner = owner_row['UploadedBy'] if owner_row else None
    if owner == user['id']:
        return None
    cursor.execute('SELECT 1 FROM BookDownloads WHERE BookID=%s AND UserID=%s LIMIT 1', (book_id, user['id']))
    if cursor.fetchone():
        return None
    uploaded, downloaded = credits_for(cursor, user['id'])
    if uploaded - downloaded <= 0:
        return 'لتنزيل هذا الكتاب ارفع كتاباً للمكتبة أولاً (كتاب مقابل كتاب) وسيُفعَّل التنزيل بعد موافقة الإدارة'
    return None


@app.route('/api/books/<int:book_id>/access', methods=['GET'])
@require_auth()
def book_access(book_id):
    """يخبر الواجهة هل يستطيع هذا المستخدم القراءة/التنزيل الآن (قبل فتح الملف)."""
    user = get_request_user()
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        denial = book_download_denial(cursor, book_id, user)
        return jsonify({"allowed": denial is None, "message": denial or ''}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/books/<int:book_id>/download', methods=['POST'])
def register_book_download(book_id):
    user = get_request_user()
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT Title FROM Books WHERE BookID = %s AND IsApproved = 1", (book_id,))
        book = cursor.fetchone()
        if not book:
            return jsonify({"error": "الكتاب غير موجود"}), 404
        denial = book_download_denial(cursor, book_id, user)
        if denial:
            return jsonify({"error": denial, "code": "UPLOAD_REQUIRED" if user else "AUTH_REQUIRED"}), (403 if user else 401)
        log_download(cursor, book_id, book['Title'], user)
        conn.commit()
        return jsonify({"message": "تم التسجيل"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/books/<int:book_id>/download-file', methods=['GET'])
@require_auth()
def download_book_file(book_id):
    user = get_request_user()
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT Title, pdf_url FROM Books WHERE BookID = %s AND IsApproved = 1", (book_id,))
        book = cursor.fetchone()
        if not book or not (book['pdf_url'] or '').strip():
            return jsonify({"error": "لا يتوفر ملف لهذا الكتاب"}), 404
        denial = book_download_denial(cursor, book_id, user)
        if denial:
            return jsonify({"error": denial, "code": "UPLOAD_REQUIRED" if user else "AUTH_REQUIRED"}), (403 if user else 401)
        log_download(cursor, book_id, book['Title'], user)
        conn.commit()
        url = book['pdf_url'].strip()
        if re.match(r'^https?://', url, re.I):
            return redirect(url)
        name = os.path.basename(url)
        ext = name.rsplit('.', 1)[-1] if '.' in name else 'pdf'
        return send_from_directory(UPLOAD_DIR, name, as_attachment=True, download_name=f"{book['Title']}.{ext}")
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# الكتب
# ---------------------------------------------------------------------------
@app.route('/api/books', methods=['GET', 'POST'])
def manage_books():
    if request.method == 'POST':
        user = get_request_user()
        if not user:
            return jsonify({"error": "يلزم تسجيل الدخول"}), 401
        staff = has_perm(user, 'books.add')

        data = request.get_json() or {}
        title = (data.get('title') or '').strip()
        author = data.get('author')
        isbn = (data.get('isbn') or '').strip() or None
        department = data.get('department')
        pub_year = to_int(data.get('publication_year'), 2026)
        publication_date = (data.get('publication_date') or '').strip() or None
        pdf_url = data.get('pdf_url', '')
        image_url = data.get('image_url', '')
        category_id = to_int(data.get('category_id'), None)
        is_available = 0 if (staff and data.get('is_available') is False) else 1
        unavailable_note = ((data.get('unavailable_note') or '').strip()[:255] or None) if staff else None

        if not title:
            return jsonify({"error": "عنوان الكتاب مطلوب"}), 400
        if not (author or '').strip():
            return jsonify({"error": "المؤلف مطلوب"}), 400
        if not (pdf_url or '').strip():
            return jsonify({"error": "ملف PDF مطلوب"}), 400
        if not (image_url or '').strip() and pdf_url:
            image_url = cover_for_pdf_url(pdf_url) or ''   # غلاف تلقائي من أول صفحة

        conn = get_db_connection()
        if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
        cursor = conn.cursor(dictionary=True)
        try:
            cursor.execute('''
                INSERT INTO Books (ISBN, Title, Author, Department, PublicationYear, PublicationDate, pdf_url, image_url, UploadedBy, IsApproved,
                                   CategoryID, IsAvailable, UnavailableNote)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ''', (isbn, title, author, department, pub_year, publication_date, pdf_url, image_url, user['id'], staff,
                  category_id, is_available, unavailable_note))
            audit(cursor, user['id'], 'ADD_BOOK', 'Book', cursor.lastrowid, title)
            conn.commit()
            return jsonify({"message": "تمت إضافة الكتاب بنجاح"}), 201
        except Error as e:
            conn.rollback()
            if e.errno == 1062:
                return jsonify({"error": "رقم ISBN مسجل مسبقاً لكتاب آخر"}), 400
            return jsonify({"error": str(e)}), 500
        finally:
            cursor.close(); conn.close()

    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(BOOK_SELECT + ' WHERE b.IsApproved = 1')
        return jsonify(decorate_books(cursor.fetchall())), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/books/<int:book_id>', methods=['PUT'])
@require_perm('books.edit')
def update_book(book_id):
    data = request.get_json() or {}
    if not (data.get('title') or '').strip():
        return jsonify({"error": "عنوان الكتاب مطلوب"}), 400
    isbn = (data.get('isbn') or '').strip() or None
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT BookID, image_url, pdf_url FROM Books WHERE BookID = %s FOR UPDATE", (book_id,))
        current = cursor.fetchone()
        if not current:
            return jsonify({"error": "الكتاب غير موجود"}), 404
        if not (data.get('image_url') or '').strip() and not (current.get('image_url') or '').strip():
            auto = cover_for_pdf_url(data.get('pdf_url') or current.get('pdf_url'))
            if auto:
                data['image_url'] = auto

        cursor.execute('''
            UPDATE Books
            SET Title=%s, Author=%s, ISBN=%s, Department=%s,
                PublicationYear=%s, PublicationDate=%s, CategoryID=%s, IsAvailable=%s, UnavailableNote=%s,
                pdf_url = CASE WHEN %s = '' THEN pdf_url ELSE %s END,
                image_url = CASE WHEN %s = '' THEN image_url ELSE %s END
            WHERE BookID=%s
        ''', (data.get('title'), data.get('author'), isbn, data.get('department'),
               to_int(data.get('publication_year'), 2026), (data.get('publication_date') or '').strip() or None,
               to_int(data.get('category_id'), None), 0 if data.get('is_available') is False else 1,
               ((data.get('unavailable_note') or '').strip()[:255] or None),
               data.get('pdf_url', ''), data.get('pdf_url', ''),
               data.get('image_url', ''), data.get('image_url', ''), book_id))
        audit(cursor, get_request_user()['id'], 'EDIT_BOOK', 'Book', book_id, data.get('title'))
        conn.commit()
        return jsonify({"message": "تم تعديل الكتاب بنجاح"}), 200
    except Error as e:
        conn.rollback()
        if e.errno == 1062:
            return jsonify({"error": "رقم ISBN مسجل مسبقاً لكتاب آخر"}), 400
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# رموز QR للأعضاء (طلبة وموظفين) + قائمة الأعضاء + المسح
# ---------------------------------------------------------------------------
MEMBER_SELECT = """SELECT u.UserID, u.Username, u.Email, u.IsActive, u.CreatedAt, u.LastLoginAt, u.QrToken, r.RoleName
                   FROM Users u JOIN Roles r ON r.RoleID = u.RoleID"""


def member_dict(r, with_qr=False):
    d = {
        'id': r['UserID'], 'name': r['Username'], 'email': r['Email'], 'role': r['RoleName'],
        'is_active': bool(r['IsActive']),
        'created_at': r['CreatedAt'].isoformat() + 'Z' if r.get('CreatedAt') else None,
        'last_login_at': r['LastLoginAt'].isoformat() + 'Z' if r.get('LastLoginAt') else None,
    }
    if with_qr:
        d['qr'] = QR_PREFIX + (r.get('QrToken') or '')
    return d


@app.route('/api/me/qr', methods=['GET'])
@require_auth()
def my_qr():
    me = get_request_user()
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(MEMBER_SELECT + " WHERE u.UserID = %s", (me['id'],))
        row = cursor.fetchone()
        if not row:
            return jsonify({"error": "المستخدم غير موجود"}), 404
        if not row['QrToken']:
            row['QrToken'] = new_qr_token()
            cursor.execute("UPDATE Users SET QrToken=%s WHERE UserID=%s", (row['QrToken'], me['id']))
            conn.commit()
        return jsonify(member_dict(row, with_qr=True)), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/members', methods=['GET'])
@require_auth('Admin')
def admin_members():
    """قائمة كل الأعضاء (الأحدث أولاً) مع رمز QR لكل عضو."""
    conn = get_db_connection()
    if not conn: return jsonify([]), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(MEMBER_SELECT + " ORDER BY u.UserID DESC")
        rows = cursor.fetchall()
        for r in rows:
            if not r['QrToken']:
                r['QrToken'] = new_qr_token()
                cursor.execute("UPDATE Users SET QrToken=%s WHERE UserID=%s", (r['QrToken'], r['UserID']))
        conn.commit()
        return jsonify([member_dict(r, with_qr=True) for r in rows]), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/members/scan', methods=['POST'])
@require_auth('Admin')
def admin_scan_member():
    """يستقبل نص QR الممسوح ويعيد بيانات العضو."""
    code = ((request.get_json() or {}).get('code') or '').strip()
    if not code.startswith(QR_PREFIX) or len(code) <= len(QR_PREFIX):
        return jsonify({"error": "هذا الرمز ليس بطاقة عضو في المكتبة"}), 400
    token = code[len(QR_PREFIX):]
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(MEMBER_SELECT + " WHERE u.QrToken = %s", (token,))
        row = cursor.fetchone()
        if not row:
            return jsonify({"error": "لم يتم العثور على عضو بهذا الرمز"}), 404
        audit(cursor, get_request_user()['id'], 'SCAN_MEMBER', 'User', row['UserID'], row['Email'])
        conn.commit()
        return jsonify(member_dict(row)), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/members/<int:user_id>/active', methods=['PUT'])
@require_auth('Admin')
def admin_toggle_member(user_id):
    me = get_request_user()
    if me['id'] == user_id:
        return jsonify({"error": "لا يمكنك تعطيل حسابك"}), 400
    active = 1 if (request.get_json() or {}).get('active') else 0
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor()
    try:
        cursor.execute("UPDATE Users SET IsActive=%s WHERE UserID=%s", (active, user_id))
        audit(cursor, me['id'], 'ENABLE_USER' if active else 'DISABLE_USER', 'User', user_id)
        conn.commit()
        return jsonify({"message": "تم تحديث حالة الحساب"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# سجلات التنزيل
# ---------------------------------------------------------------------------
@app.route('/api/admin/downloads', methods=['GET'])
@require_auth('Admin')
def admin_downloads():
    conn = get_db_connection()
    if not conn: return jsonify([]), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute('''
            SELECT d.DownloadID AS id, d.BookID, COALESCE(d.BookTitle, b.Title) AS BookTitle,
                   d.UserID, u.Username AS StudentName, u.Email AS StudentEmail, d.DownloadedAt
            FROM BookDownloads d
            LEFT JOIN Users u ON u.UserID = d.UserID
            LEFT JOIN Books b ON b.BookID = d.BookID
            ORDER BY d.DownloadedAt DESC, d.DownloadID DESC
        ''')
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/users/<int:user_id>/downloads', methods=['GET'])
@require_auth()
def user_downloads(user_id):
    me = get_request_user()
    if me['id'] != user_id and not is_staff(me):
        return jsonify({"error": "ليست لديك صلاحية"}), 403
    conn = get_db_connection()
    if not conn: return jsonify([]), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute('''
            SELECT d.DownloadID AS id, d.BookID, COALESCE(d.BookTitle, b.Title) AS BookTitle,
                   b.Author, b.Department, d.DownloadedAt
            FROM BookDownloads d
            LEFT JOIN Books b ON b.BookID = d.BookID
            WHERE d.UserID = %s
            ORDER BY d.DownloadedAt DESC, d.DownloadID DESC
        ''', (user_id,))
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/books', methods=['GET'])
@require_auth(*STAFF_ROLES)
def admin_get_books():
    conn = get_db_connection()
    if not conn: return jsonify([]), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(BOOK_SELECT)
        return jsonify(decorate_books(cursor.fetchall())), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


ITEM_TABLES = {'book': ('Books', 'BookID'), 'project': ('GraduationProjects', 'ProjectID')}


@app.route('/api/admin/approve/<string:item_type>/<int:id>', methods=['PUT'])
@require_perm('uploads.approve')
def approve_item(item_type, id):
    if item_type not in ITEM_TABLES:
        return jsonify({"error": "نوع غير صالح"}), 400
    table, id_col = ITEM_TABLES[item_type]
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor()
    try:
        cursor.execute(f"SELECT UploadedBy, Title FROM {table} WHERE {id_col} = %s", (id,))
        owner = cursor.fetchone()
        cursor.execute(f"UPDATE {table} SET IsApproved = 1 WHERE {id_col} = %s", (id,))
        audit(cursor, get_request_user()['id'], 'APPROVE', table, id)
        if owner and owner[0]:
            kind = 'كتابك' if item_type == 'book' else 'مشروعك'
            notify_user(cursor, owner[0], f"🎉 تمت الموافقة على {kind}", f"«{owner[1]}» أصبح متاحاً الآن في المكتبة.", item_type, id)
        conn.commit()
        return jsonify({"message": "تمت الموافقة بنجاح"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/delete/<string:item_type>/<int:id>', methods=['DELETE'])
@require_perm('items.delete')
def admin_delete_item(item_type, id):
    if item_type not in ITEM_TABLES:
        return jsonify({"error": "نوع غير صالح"}), 400
    table, id_col = ITEM_TABLES[item_type]
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor()
    try:
        cursor.execute(f"SELECT UploadedBy, Title, IsApproved FROM {table} WHERE {id_col} = %s", (id,))
        owner = cursor.fetchone()
        cursor.execute(f"DELETE FROM {table} WHERE {id_col} = %s", (id,))
        audit(cursor, get_request_user()['id'], 'DELETE', table, id)
        if owner and owner[0] and not owner[2]:
            kind = 'كتابك' if item_type == 'book' else 'مشروعك'
            notify_user(cursor, owner[0], f"تعذّر قبول {kind}", f"«{owner[1]}» لم يُقبل للنشر. راجع إدارة المكتبة للتفاصيل.", item_type, id)
        conn.commit()
        return jsonify({"message": "تم الحذف بنجاح"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# مشاريع التخرج
# ---------------------------------------------------------------------------
@app.route('/api/projects', methods=['GET', 'POST'])
def manage_projects():
    if request.method == 'POST':
        user = get_request_user()
        if not user:
            return jsonify({"error": "يلزم تسجيل الدخول"}), 401
        data = request.get_json() or {}
        if not (data.get('title') or '').strip():
            return jsonify({"error": "عنوان المشروع مطلوب"}), 400
        if not (data.get('students') or '').strip():
            return jsonify({"error": "أسماء الطلبة مطلوبة"}), 400
        if not (data.get('supervisor') or '').strip():
            return jsonify({"error": "اسم المشرف مطلوب"}), 400
        if not (data.get('pdf_url') or '').strip():
            return jsonify({"error": "ملف PDF مطلوب"}), 400
        conn = get_db_connection()
        if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
        cursor = conn.cursor(dictionary=True)
        try:
            cursor.execute('''
                INSERT INTO GraduationProjects (Title, Department, Students, Supervisor, Year, pdf_url, image_url, UploadedBy, IsApproved)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ''', (data.get('title'), data.get('department'), data.get('students'), data.get('supervisor'),
                   str(data.get('year') or '2026'), data.get('pdf_url', ''), data.get('image_url', ''),
                   user['id'], has_perm(user, 'projects.add')))
            audit(cursor, user['id'], 'ADD_PROJECT', 'Project', cursor.lastrowid, data.get('title'))
            conn.commit()
            return jsonify({"message": "تم رفع المشروع بنجاح"}), 201
        except Error as e:
            conn.rollback()
            return jsonify({"error": str(e)}), 500
        finally:
            cursor.close(); conn.close()

    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute('SELECT ProjectID AS id, Title, Department, Students, Supervisor, Year, pdf_url, image_url, IsApproved FROM GraduationProjects WHERE IsApproved = 1')
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/projects/<int:project_id>', methods=['PUT'])
@require_perm('projects.edit')
def update_project(project_id):
    data = request.get_json() or {}
    if not (data.get('title') or '').strip():
        return jsonify({"error": "عنوان المشروع مطلوب"}), 400
    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor()
    try:
        cursor.execute('''
            UPDATE GraduationProjects
            SET Title=%s, Department=%s, Students=%s, Supervisor=%s, Year=%s,
                pdf_url = CASE WHEN %s = '' THEN pdf_url ELSE %s END,
                image_url = CASE WHEN %s = '' THEN image_url ELSE %s END
            WHERE ProjectID=%s
        ''', (data.get('title'), data.get('department'), data.get('students'), data.get('supervisor'),
               str(data.get('year') or '2026'),
               data.get('pdf_url', ''), data.get('pdf_url', ''),
               data.get('image_url', ''), data.get('image_url', ''), project_id))
        audit(cursor, get_request_user()['id'], 'EDIT_PROJECT', 'Project', project_id, data.get('title'))
        conn.commit()
        return jsonify({"message": "تم تعديل المشروع بنجاح"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


@app.route('/api/admin/projects', methods=['GET'])
@require_auth(*STAFF_ROLES)
def admin_projects():
    conn = get_db_connection()
    if not conn: return jsonify([]), 500
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute('SELECT ProjectID AS id, Title, Department, Students, Supervisor, Year, pdf_url, image_url, IsApproved FROM GraduationProjects')
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()


# ---------------------------------------------------------------------------
# الأنشطة (القراءة للجميع، الإضافة والحذف للموظفين)
# ---------------------------------------------------------------------------
@app.route('/api/activities', methods=['GET', 'POST', 'DELETE'])
@app.route('/api/activities/<int:activity_id>', methods=['DELETE'])
def manage_activities(activity_id=None):
    user = None
    if request.method != 'GET':
        user = get_request_user()
        if not user:
            return jsonify({"error": "يلزم تسجيل الدخول"}), 401
        if not has_perm(user, 'activities.manage'):
            return jsonify({"error": "ليست لديك صلاحية لتنفيذ هذا الإجراء"}), 403

    conn = get_db_connection()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    cursor = conn.cursor(dictionary=True)
    try:
        if request.method == 'POST':
            d = request.get_json() or {}
            if not (d.get('title') or '').strip():
                return jsonify({"error": "عنوان النشاط مطلوب"}), 400
            when = None
            raw_date = (d.get('date') or '').strip()
            if raw_date:
                try:
                    when = datetime.strptime(raw_date[:10], '%Y-%m-%d')
                except ValueError:
                    return jsonify({"error": "صيغة التاريخ يجب أن تكون YYYY-MM-DD"}), 400
            cursor.execute('INSERT INTO Activities (Title, Description, ActivityDate, ImageUrl, Department) VALUES (%s, %s, COALESCE(%s, UTC_TIMESTAMP()), %s, %s)',
                           (d.get('title'), d.get('description'), when, d.get('image_url') or None, d.get('department') or None))
            audit(cursor, user['id'], 'ADD_ACTIVITY', 'Activity', cursor.lastrowid, d.get('title'))
            conn.commit()
            return jsonify({"message": "تم النشر"}), 201

        if request.method == 'DELETE':
            aid = activity_id or to_int(request.args.get('id'), None)
            if aid is None:
                return jsonify({"error": "معرّف النشاط مطلوب"}), 400
            cursor.execute('DELETE FROM Activities WHERE ActivityID=%s', (aid,))
            audit(cursor, user['id'], 'DELETE_ACTIVITY', 'Activity', aid)
            conn.commit()
            return jsonify({"message": "تم الحذف"}), 200

        cursor.execute('SELECT ActivityID AS id, Title, Description, ActivityDate, ImageUrl AS image_url, Department FROM Activities ORDER BY ActivityDate DESC')
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close(); conn.close()

# ===========================================================================
# ميزات جديدة: الإشعارات، التقييم والمفضلة، الإحصائيات، سجل التدقيق، التصدير، الباركود
# ===========================================================================
def _db():
    conn = get_db_connection()
    return conn, (conn.cursor(dictionary=True) if conn else None)


# ---------------- الإشعارات ----------------
@app.route('/api/me/notifications', methods=['GET'])
@require_auth()
def my_notifications():
    me = get_request_user()
    conn, cur = _db()
    if not conn: return jsonify({"items": [], "unread": 0}), 500
    try:
        cur.execute("SELECT NotificationID AS id, Title, Body, EntityType, EntityID, IsRead, CreatedAt "
                    "FROM Notifications WHERE UserID=%s ORDER BY NotificationID DESC LIMIT 50", (me['id'],))
        items = serialize(cur.fetchall())
        return jsonify({"items": items, "unread": sum(1 for i in items if not i['IsRead'])}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/me/notifications/read', methods=['PUT'])
@require_auth()
def my_notifications_read():
    me = get_request_user()
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("UPDATE Notifications SET IsRead=1 WHERE UserID=%s", (me['id'],))
        conn.commit()
        return jsonify({"message": "تم"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ---------------- التقييم والمفضلة ----------------
@app.route('/api/books/<int:book_id>/rate', methods=['POST'])
@require_auth()
def rate_book(book_id):
    me = get_request_user()
    rating = to_int((request.get_json() or {}).get('rating'), 0)
    if rating < 1 or rating > 5:
        return jsonify({"error": "التقييم من 1 إلى 5"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("SELECT 1 FROM Books WHERE BookID=%s AND IsApproved=1", (book_id,))
        if not cur.fetchone():
            return jsonify({"error": "الكتاب غير موجود"}), 404
        cur.execute("INSERT INTO BookRatings (BookID, UserID, Rating) VALUES (%s,%s,%s) "
                    "ON DUPLICATE KEY UPDATE Rating=VALUES(Rating)", (book_id, me['id'], rating))
        conn.commit()
        cur.execute("SELECT ROUND(AVG(Rating),1) AS avg_rating, COUNT(*) AS ratings_count FROM BookRatings WHERE BookID=%s", (book_id,))
        return jsonify(cur.fetchone()), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/me/ratings', methods=['GET'])
@require_auth()
def my_ratings():
    me = get_request_user()
    conn, cur = _db()
    if not conn: return jsonify({}), 500
    try:
        cur.execute("SELECT BookID, Rating FROM BookRatings WHERE UserID=%s", (me['id'],))
        return jsonify({str(r['BookID']): r['Rating'] for r in cur.fetchall()}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/me/favorites', methods=['GET'])
@require_auth()
def my_favorites():
    me = get_request_user()
    conn, cur = _db()
    if not conn: return jsonify([]), 500
    try:
        cur.execute("SELECT BookID FROM Favorites WHERE UserID=%s ORDER BY CreatedAt DESC", (me['id'],))
        return jsonify([r['BookID'] for r in cur.fetchall()]), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/books/<int:book_id>/favorite', methods=['POST', 'DELETE'])
@require_auth()
def toggle_favorite(book_id):
    me = get_request_user()
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        if request.method == 'POST':
            cur.execute("INSERT IGNORE INTO Favorites (UserID, BookID) VALUES (%s,%s)", (me['id'], book_id))
        else:
            cur.execute("DELETE FROM Favorites WHERE UserID=%s AND BookID=%s", (me['id'], book_id))
        conn.commit()
        return jsonify({"favorite": request.method == 'POST'}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ---------------- الأكثر تنزيلاً + الباركود ----------------
@app.route('/api/stats/top-books', methods=['GET'])
def top_books():
    limit = min(max(to_int(request.args.get('limit'), 10), 1), 50)
    conn, cur = _db()
    if not conn: return jsonify([]), 500
    try:
        cur.execute(BOOK_SELECT + " WHERE b.IsApproved = 1 AND b.DownloadsCount > 0 "
                    "ORDER BY b.DownloadsCount DESC, b.BookID DESC LIMIT %s", (limit,))
        return jsonify(decorate_books(cur.fetchall())), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/books/barcode/<path:code>', methods=['GET'])
def book_by_barcode(code):
    """بحث عن كتاب بالباركود: ISBN (بدون شرطات) أو رقم الكتاب في المكتبة."""
    clean = re.sub(r'[^0-9Xx]', '', code)
    if not clean:
        return jsonify({"error": "باركود غير صالح"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute(BOOK_SELECT + " WHERE b.IsApproved = 1 AND REPLACE(IFNULL(b.ISBN,''),'-','') = %s LIMIT 1", (clean,))
        row = cur.fetchone()
        if not row and clean.isdigit() and len(clean) < 8:
            cur.execute(BOOK_SELECT + " WHERE b.IsApproved = 1 AND b.BookID = %s", (int(clean),))
            row = cur.fetchone()
        if not row:
            return jsonify({"error": "لم يتم العثور على كتاب بهذا الباركود"}), 404
        return jsonify(decorate_books([row])[0]), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ---------------- إحصائيات لوحة المدير ----------------
@app.route('/api/admin/stats', methods=['GET'])
@require_perm('reports.books')
def admin_stats():
    conn, cur = _db()
    if not conn: return jsonify({}), 500
    try:
        out = {}
        cur.execute("SELECT COUNT(*) c FROM Books WHERE IsApproved=1"); out['books'] = cur.fetchone()['c']
        cur.execute("SELECT COUNT(*) c FROM GraduationProjects WHERE IsApproved=1"); out['projects'] = cur.fetchone()['c']
        cur.execute("SELECT COUNT(*) c FROM BookDownloads"); out['downloads'] = cur.fetchone()['c']
        is_admin_user = get_request_user()['role'] == 'Admin'
        if is_admin_user:
            cur.execute("SELECT COUNT(*) c FROM Users"); out['members'] = cur.fetchone()['c']
        cur.execute("""SELECT COALESCE(NULLIF(b.Department,''),'غير محدد') AS department,
                              COUNT(DISTINCT b.BookID) AS books,
                              COALESCE(SUM(b.DownloadsCount),0) AS downloads
                       FROM Books b WHERE b.IsApproved=1 GROUP BY department ORDER BY downloads DESC, books DESC""")
        out['by_department'] = [{**r, 'downloads': int(r['downloads'])} for r in cur.fetchall()]
        cur.execute("""SELECT DATE_FORMAT(DownloadedAt,'%Y-%m') AS month, COUNT(*) AS downloads
                       FROM BookDownloads WHERE DownloadedAt >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 6 MONTH)
                       GROUP BY month ORDER BY month""")
        out['by_month'] = cur.fetchall()
        if is_admin_user:
            cur.execute("""SELECT r.RoleName AS role, COUNT(*) AS n FROM Users u JOIN Roles r ON r.RoleID=u.RoleID GROUP BY r.RoleName""")
            out['by_role'] = cur.fetchall()
        return jsonify(out), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ---------------- سجل التدقيق (للمدير فقط) ----------------
@app.route('/api/admin/audit', methods=['GET'])
@require_auth('Admin')
def admin_audit():
    limit = min(max(to_int(request.args.get('limit'), 200), 1), 1000)
    action = (request.args.get('action') or '').strip()
    filter_user = to_int(request.args.get('user_id'), None)
    conn, cur = _db()
    if not conn: return jsonify([]), 500
    try:
        sql = '''SELECT a.LogID AS id, a.UserID, u.Username AS UserName, u.Email AS UserEmail, a.Action, a.EntityType,
                        a.EntityID, a.Details, a.IPAddress, a.CreatedAt
                 FROM AuditLog a LEFT JOIN Users u ON u.UserID = a.UserID'''
        params, where = [], []
        if action:
            where.append('a.Action = %s'); params.append(action)
        if filter_user is not None:
            where.append('a.UserID = %s'); params.append(filter_user)
        if where:
            sql += ' WHERE ' + ' AND '.join(where)
        sql += ' ORDER BY a.LogID DESC LIMIT %s'; params.append(limit)
        cur.execute(sql, params)
        rows = serialize(cur.fetchall())
        cur.execute("SELECT DISTINCT Action FROM AuditLog ORDER BY Action")
        return jsonify({"items": rows, "actions": [r['Action'] for r in cur.fetchall()]}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ---------------- تصدير التقارير: Excel + صفحة طباعة (PDF) ----------------
def _export_data(cur, kind):
    if kind == 'members':
        cur.execute(MEMBER_SELECT + " ORDER BY u.UserID")
        rows = cur.fetchall()
        head = ['#', 'الاسم', 'البريد', 'الدور', 'الحالة', 'تاريخ التسجيل', 'آخر دخول']
        data = [[r['UserID'], r['Username'], r['Email'], r['RoleName'], 'نشط' if r['IsActive'] else 'معطّل',
                 str(r['CreatedAt'] or '')[:16], str(r['LastLoginAt'] or '')[:16]] for r in rows]
        return 'تقرير الأعضاء', head, data
    if kind == 'staff':
        cur.execute("""SELECT u.UserID, u.Username, u.Email, r.RoleName, u.IsActive, sp.JobTitle, sp.Phone, sp.Department, u.LastLoginAt
                       FROM Users u JOIN Roles r ON r.RoleID=u.RoleID LEFT JOIN StaffProfiles sp ON sp.UserID=u.UserID
                       WHERE r.RoleName IN ('Admin','Librarian') ORDER BY u.UserID""")
        rows = cur.fetchall()
        head = ['#', 'الاسم', 'البريد', 'الدور', 'الحالة', 'المسمى الوظيفي', 'الهاتف', 'القسم', 'آخر دخول']
        data = [[r['UserID'], r['Username'], r['Email'], r['RoleName'], 'نشط' if r['IsActive'] else 'معطّل',
                 r['JobTitle'] or '', r['Phone'] or '', r['Department'] or '', str(r['LastLoginAt'] or '')[:16]] for r in rows]
        return 'تقرير الموظفين', head, data
    if kind == 'downloads':
        cur.execute('''SELECT d.DownloadID, COALESCE(d.BookTitle, b.Title) AS BookTitle, b.Department,
                              u.Username, u.Email, d.DownloadedAt
                       FROM BookDownloads d LEFT JOIN Users u ON u.UserID=d.UserID LEFT JOIN Books b ON b.BookID=d.BookID
                       ORDER BY d.DownloadedAt DESC, d.DownloadID DESC''')
        rows = cur.fetchall()
        head = ['#', 'الكتاب', 'القسم', 'الطالب', 'البريد', 'وقت التنزيل (UTC)']
        data = [[r['DownloadID'], r['BookTitle'], r['Department'] or '', r['Username'] or '—', r['Email'] or '',
                 str(r['DownloadedAt'] or '')[:16]] for r in rows]
        return 'تقرير التنزيلات', head, data
    if kind == 'books':
        cur.execute("SELECT BookID, Title, Author, Department, PublicationYear, DownloadsCount FROM Books WHERE IsApproved=1 ORDER BY Department, Title")
        rows = cur.fetchall()
        head = ['#', 'العنوان', 'المؤلف', 'القسم', 'السنة', 'التنزيلات']
        data = [[r['BookID'], r['Title'], r['Author'] or '', r['Department'] or '',
                 r['PublicationYear'] or '', r['DownloadsCount']] for r in rows]
        return 'تقرير الكتب', head, data
    return None, None, None


@app.route('/api/admin/export/<string:kind>.<string:fmt>', methods=['GET'])
@require_auth(*STAFF_ROLES)
def admin_export(kind, fmt):
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        if kind in ('members', 'downloads', 'staff') and get_request_user()['role'] != 'Admin':
            return jsonify({"error": "هذا التقرير متاح لمدير النظام فقط"}), 403
        if kind != 'books' and kind not in ('members', 'downloads', 'staff'):
            return jsonify({"error": "نوع التقرير غير مدعوم"}), 400
        if kind == 'books' and not has_perm(get_request_user(), 'reports.books'):
            return jsonify({"error": "ليست لديك صلاحية لتنفيذ هذا الإجراء"}), 403
        title, head, data = _export_data(cur, kind)
        if not title or fmt not in ('xlsx', 'html'):
            return jsonify({"error": "نوع التقرير غير مدعوم"}), 400
        audit(cur, get_request_user()['id'], 'EXPORT', kind, None, fmt)
        conn.commit()
        stamp = utcnow().strftime('%Y-%m-%d')
        if fmt == 'xlsx':
            from openpyxl import Workbook
            from openpyxl.styles import Font, PatternFill, Alignment
            wb = Workbook(); ws = wb.active; ws.title = title[:30]; ws.sheet_view.rightToLeft = True
            ws.append(head)
            for row in data: ws.append(row)
            for c in ws[1]:
                c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='B8893A')
                c.alignment = Alignment(horizontal='center')
            for i, h in enumerate(head, 1):
                width = max([len(str(h))] + [len(str(r[i - 1])) for r in data[:200]]) + 3
                ws.column_dimensions[chr(64 + i)].width = min(width, 60)
            ws.freeze_panes = 'A2'
            buf = io.BytesIO(); wb.save(buf); buf.seek(0)
            from flask import send_file
            return send_file(buf, as_attachment=True, download_name=f"{kind}_{stamp}.xlsx",
                             mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        # صفحة جاهزة للطباعة: من المتصفح اختر "حفظ كـ PDF"
        esc = html_lib.escape
        th = ''.join(f'<th>{esc(str(h))}</th>' for h in head)
        trs = ''.join('<tr>' + ''.join(f'<td>{esc(str(c))}</td>' for c in r) + '</tr>' for r in data)
        page = f"""<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>{esc(title)}</title>
<style>body{{font-family:Cairo,Tahoma,Arial,sans-serif;background:#FBF4E2;color:#5A4824;margin:24px}}
h1{{color:#8A6A2A;margin:0 0 4px}}p{{margin:0 0 16px;color:#9A8860}}
table{{border-collapse:collapse;width:100%;background:#fff}}th{{background:#B8893A;color:#fff}}
th,td{{border:1px solid #E8D5A6;padding:8px 10px;text-align:right;font-size:14px}}tr:nth-child(even) td{{background:#FFF9EA}}
button{{background:#B8893A;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-size:15px;cursor:pointer;margin-bottom:14px}}
@media print{{button{{display:none}}body{{background:#fff;margin:0}}}}</style></head><body>
<button onclick="window.print()">🖨️ طباعة / حفظ كـ PDF</button>
<h1>{esc(title)} — مكتبة جامعة الزنتان</h1><p>تاريخ التقرير: {stamp} · عدد السجلات: {len(data)}</p>
<table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></body></html>"""
        return page, 200, {'Content-Type': 'text/html; charset=utf-8'}
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()



# ===========================================================================
# أقسام الكتب (يديرها الموظفون، والصورة اختيارية)
# ===========================================================================
DEFAULT_CATEGORIES = [
    'الروايات والقصص الأدبية', 'الديانة الإسلامية', 'التنمية البشرية وتطوير الذات', 'التاريخ', 'الفقه الإسلامي', 'الأدب',
    'تفسير القرآن الكريم', 'العقيدة الإسلامية', 'علم الفلسفة والمنطق', 'الثقافة', 'سير وتراجم وحياة الأعلام من الناس',
    'السيرة النبوية محمد صلى الله عليه وسلم', 'علم النفس', 'الفلسفة الإسلامية', 'تعليم اللغة الانجليزية English',
    'الأدب العربي', 'اللغة العربية', 'علوم القرآن الكريم والسنة النبوية', 'علوم سياسية وإستراتيجية', 'التأريخ', 'التزكية',
    'المصاحف الشريفة', 'الهندسة', 'الشعر والشعراء', 'التربية والتعليم', 'كتب إسلامية', 'كتب علمية', 'علوم الفلك',
    'ثقافة عامة', 'دراسات عليا', 'أبحاث علمية', 'مجلات علمية', 'أوراق بحثية', 'المزيد من أقسام الكتب',
]


def seed_categories():
    conn = get_db_connection()
    if not conn: return
    cur = conn.cursor()
    try:
        cur.execute("SELECT COUNT(*) FROM Categories")
        if cur.fetchone()[0] == 0:
            for i, name in enumerate(DEFAULT_CATEGORIES):
                cur.execute("INSERT IGNORE INTO Categories (Name, SortOrder) VALUES (%s,%s)", (name, i))
            conn.commit()
    except Error as e:
        print(f"تعذر تعبئة الأقسام الافتراضية: {e}")
    finally:
        cur.close(); conn.close()


@app.route('/api/categories', methods=['GET'])
def list_categories():
    conn, cur = _db()
    if not conn: return jsonify([]), 500
    try:
        cur.execute("""SELECT c.CategoryID AS id, c.Name, c.ImageUrl AS image_url, c.SortOrder,
                              (SELECT COUNT(*) FROM Books b WHERE b.CategoryID = c.CategoryID AND b.IsApproved = 1) AS books_count
                       FROM Categories c ORDER BY c.SortOrder, c.CategoryID""")
        return jsonify(cur.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/categories', methods=['POST'])
@require_perm('categories.manage')
def create_category():
    d = request.get_json() or {}
    name = (d.get('name') or '').strip()
    if not name:
        return jsonify({"error": "اسم القسم مطلوب"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("SELECT COALESCE(MAX(SortOrder),0)+1 AS n FROM Categories")
        order = cur.fetchone()['n']
        cur.execute("INSERT INTO Categories (Name, ImageUrl, SortOrder) VALUES (%s,%s,%s)",
                    (name[:150], d.get('image_url') or None, order))
        audit(cur, get_request_user()['id'], 'ADD_CATEGORY', 'Category', cur.lastrowid, name)
        conn.commit()
        return jsonify({"message": "تمت إضافة القسم"}), 201
    except Error as e:
        conn.rollback()
        if e.errno == 1062:
            return jsonify({"error": "هذا القسم موجود مسبقاً"}), 400
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/categories/<int:cid>', methods=['PUT'])
@require_perm('categories.manage')
def update_category(cid):
    d = request.get_json() or {}
    name = (d.get('name') or '').strip()
    if not name:
        return jsonify({"error": "اسم القسم مطلوب"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        # الصورة: نص فارغ = إبقاء الحالية، "REMOVE" = حذفها
        img = d.get('image_url') or ''
        cur.execute("""UPDATE Categories SET Name=%s,
                       ImageUrl = CASE WHEN %s = '' THEN ImageUrl WHEN %s = 'REMOVE' THEN NULL ELSE %s END
                       WHERE CategoryID=%s""", (name[:150], img, img, img, cid))
        audit(cur, get_request_user()['id'], 'EDIT_CATEGORY', 'Category', cid, name)
        conn.commit()
        return jsonify({"message": "تم تعديل القسم"}), 200
    except Error as e:
        conn.rollback()
        if e.errno == 1062:
            return jsonify({"error": "هذا الاسم مستخدم لقسم آخر"}), 400
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/categories/<int:cid>', methods=['DELETE'])
@require_perm('categories.manage')
def delete_category(cid):
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("UPDATE Books SET CategoryID=NULL WHERE CategoryID=%s", (cid,))
        cur.execute("DELETE FROM Categories WHERE CategoryID=%s", (cid,))
        audit(cur, get_request_user()['id'], 'DELETE_CATEGORY', 'Category', cid)
        conn.commit()
        return jsonify({"message": "تم حذف القسم (الكتب بقيت دون قسم)"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ===========================================================================
# المشاركة في الأنشطة والمسابقات (الطالب يقدّم، الموظف يراجع، ويصل الطالب إشعار)
# ===========================================================================
@app.route('/api/activities/<int:activity_id>/participate', methods=['POST'])
@require_auth()
def participate_activity(activity_id):
    me = get_request_user()
    d = request.get_json() or {}
    talent = (d.get('talent') or '').strip()
    if not talent:
        return jsonify({"error": "اكتب موهبتك أو مشاركتك"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("SELECT Title FROM Activities WHERE ActivityID=%s", (activity_id,))
        act = cur.fetchone()
        if not act:
            return jsonify({"error": "النشاط غير موجود"}), 404
        cur.execute("SELECT 1 FROM ActivityParticipation WHERE ActivityID=%s AND UserID=%s AND Status IN ('Pending','Approved') LIMIT 1",
                    (activity_id, me['id']))
        if cur.fetchone():
            return jsonify({"error": "لديك طلب مشاركة سابق في هذا النشاط"}), 400
        cur.execute("""INSERT INTO ActivityParticipation (ActivityID, UserID, FullName, Email, Talent, Participation, ImageUrl)
                       VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                    (activity_id, me['id'], (d.get('full_name') or me['name'])[:150], me['email'], talent[:200],
                     (d.get('participation') or '')[:2000], d.get('image_url') or None))
        audit(cur, me['id'], 'ADD_PARTICIPATION', 'Activity', activity_id, talent[:100])
        notify_user(cur, me['id'], '📨 تم استلام طلب مشاركتك', f"طلبك في «{act['Title']}» بانتظار مراجعة الإدارة.", 'activity', activity_id)
        conn.commit()
        return jsonify({"message": "تم إرسال طلب المشاركة وسيصلك إشعار بالنتيجة"}), 201
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/activity-participation', methods=['GET'])
@require_perm('participation.review')
def admin_participation():
    conn, cur = _db()
    if not conn: return jsonify([]), 500
    try:
        cur.execute("""SELECT p.ParticipationID AS id, p.ActivityID, a.Title AS ActivityTitle, p.UserID, p.FullName, p.Email,
                              p.Talent, p.Participation, p.ImageUrl AS image_url, p.Status, p.CreatedAt
                       FROM ActivityParticipation p LEFT JOIN Activities a ON a.ActivityID = p.ActivityID
                       ORDER BY p.ParticipationID DESC""")
        return jsonify(serialize(cur.fetchall())), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/activity-participation/<int:pid>', methods=['PUT'])
@require_perm('participation.review')
def review_participation(pid):
    me = get_request_user()
    status = (request.get_json() or {}).get('status')
    if status not in ('Approved', 'Rejected'):
        return jsonify({"error": "حالة غير صالحة"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("""SELECT p.UserID, p.ActivityID, a.Title FROM ActivityParticipation p
                       LEFT JOIN Activities a ON a.ActivityID = p.ActivityID WHERE p.ParticipationID=%s FOR UPDATE""", (pid,))
        row = cur.fetchone()
        if not row:
            return jsonify({"error": "الطلب غير موجود"}), 404
        cur.execute("UPDATE ActivityParticipation SET Status=%s, ReviewedBy=%s, ReviewedAt=%s WHERE ParticipationID=%s",
                    (status, me['id'], utcnow(), pid))
        audit(cur, me['id'], 'REVIEW_PARTICIPATION', 'Participation', pid, status)
        title = row['Title'] or 'النشاط'
        if status == 'Approved':
            notify_user(cur, row['UserID'], '🎉 تمت الموافقة على مشاركتك',
                        f"تمت الموافقة على انضمامك إلى «{title}». بالتوفيق!", 'activity', row['ActivityID'])
        else:
            notify_user(cur, row['UserID'], 'تعذّرت الموافقة على مشاركتك',
                        f"نعتذر، لم يتم قبول طلب مشاركتك في «{title}». يمكنك التواصل مع إدارة المكتبة.", 'activity', row['ActivityID'])
        conn.commit()
        return jsonify({"message": "تم قبول الطلب وإشعار الطالب" if status == 'Approved' else "تم رفض الطلب وإشعار الطالب"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


# ===========================================================================
# واجهة الموظفين: الصلاحيات + ملفات الموظفين + أدوات المدير
# ===========================================================================
@app.route('/api/me/permissions', methods=['GET'])
@require_auth()
def my_permissions():
    me = get_request_user()
    return jsonify({"role": me['role'], "permissions": sorted(role_permissions(me['role']))}), 200


@app.route('/api/admin/permissions', methods=['GET', 'PUT'])
@require_auth('Admin')
def admin_permissions():
    """المدير: عرض/تعديل صلاحيات أمين المكتبة."""
    if request.method == 'PUT':
        incoming = (request.get_json() or {}).get('permissions') or {}
        conn, cur = _db()
        if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
        try:
            cur.execute("SELECT RoleID FROM Roles WHERE RoleName='Librarian'")
            role = cur.fetchone()
            if not role: return jsonify({"error": "دور أمين المكتبة غير موجود"}), 404
            for key, _ in PERMISSION_CATALOG:
                cur.execute("""INSERT INTO RolePermissions (RoleID, PermKey, Allowed) VALUES (%s,%s,%s)
                               ON DUPLICATE KEY UPDATE Allowed=VALUES(Allowed)""",
                            (role['RoleID'], key, 1 if incoming.get(key) else 0))
            audit(cur, get_request_user()['id'], 'EDIT_PERMISSIONS', 'Role', role['RoleID'],
                  ','.join(k for k in incoming if incoming.get(k) and k in PERMISSION_KEYS))
            conn.commit()
            _perm_cache['t'] = 0.0
            _perm_cache['data'] = {}
            return jsonify({"message": "تم حفظ الصلاحيات"}), 200
        except Error as e:
            conn.rollback()
            return jsonify({"error": str(e)}), 500
        finally:
            cur.close(); conn.close()
    _perm_cache['t'] = 0.0
    granted = role_permissions('Librarian')
    return jsonify({"catalog": [{"key": k, "label": l, "allowed": k in granted} for k, l in PERMISSION_CATALOG]}), 200


@app.route('/api/admin/staff', methods=['GET'])
@require_auth('Admin')
def admin_staff_list():
    """قائمة الموظفين (أمناء المكتبة والمدراء) مع بياناتهم الوظيفية ونشاطهم في آخر 30 يوماً."""
    conn, cur = _db()
    if not conn: return jsonify([]), 500
    try:
        cur.execute("""SELECT u.UserID, u.Username, u.Email, u.IsActive, u.CreatedAt, u.LastLoginAt, u.QrToken, r.RoleName,
                              sp.JobTitle, sp.Phone, sp.Department, sp.HiredAt, sp.Notes,
                              (SELECT COUNT(*) FROM AuditLog a WHERE a.UserID=u.UserID AND a.Action IN
                                 ('ADD_BOOK','EDIT_BOOK','ADD_PROJECT','EDIT_PROJECT','ADD_ACTIVITY','APPROVE','DELETE')
                                 AND a.CreatedAt >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)) AS actions_30d
                       FROM Users u JOIN Roles r ON r.RoleID=u.RoleID
                       LEFT JOIN StaffProfiles sp ON sp.UserID=u.UserID
                       WHERE r.RoleName IN ('Admin','Librarian') ORDER BY r.RoleName, u.UserID""")
        out = []
        for r in cur.fetchall():
            d = member_dict(r, with_qr=True)
            d.update({'job_title': r['JobTitle'], 'phone': r['Phone'], 'department': r['Department'],
                      'hired_at': r['HiredAt'].isoformat() if r['HiredAt'] else None,
                      'notes': r['Notes'], 'actions_30d': r['actions_30d']})
            out.append(d)
        return jsonify(out), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/staff/<int:user_id>', methods=['PUT'])
@require_auth('Admin')
def admin_staff_update(user_id):
    data = request.get_json() or {}
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        name = (data.get('name') or '').strip()
        if name:
            cur.execute("UPDATE Users SET Username=%s WHERE UserID=%s", (name[:100], user_id))
        cur.execute("""INSERT INTO StaffProfiles (UserID, JobTitle, Phone, Department, Notes) VALUES (%s,%s,%s,%s,%s)
                       ON DUPLICATE KEY UPDATE JobTitle=VALUES(JobTitle), Phone=VALUES(Phone),
                                               Department=VALUES(Department), Notes=VALUES(Notes)""",
                    (user_id, (data.get('job_title') or '').strip()[:120] or None,
                     (data.get('phone') or '').strip()[:30] or None,
                     (data.get('department') or '').strip()[:150] or None,
                     (data.get('notes') or '').strip()[:500] or None))
        audit(cur, get_request_user()['id'], 'EDIT_STAFF', 'User', user_id)
        conn.commit()
        return jsonify({"message": "تم حفظ بيانات الموظف"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/members/<int:user_id>/role', methods=['PUT'])
@require_auth('Admin')
def admin_change_role(user_id):
    me = get_request_user()
    if me['id'] == user_id:
        return jsonify({"error": "لا يمكنك تغيير دور حسابك"}), 400
    role_name = (request.get_json() or {}).get('role')
    if role_name not in ('Admin', 'Librarian', 'Student'):
        return jsonify({"error": "دور غير صالح"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("UPDATE Users SET RoleID=(SELECT RoleID FROM Roles WHERE RoleName=%s) WHERE UserID=%s", (role_name, user_id))
        audit(cur, me['id'], 'CHANGE_ROLE', 'User', user_id, role_name)
        conn.commit()
        return jsonify({"message": "تم تغيير الدور"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/members/<int:user_id>/reset-password', methods=['POST'])
@require_auth('Admin')
def admin_reset_member_password(user_id):
    me = get_request_user()
    password = (request.get_json() or {}).get('password') or ''
    if len(password) < 8:
        return jsonify({"error": "كلمة المرور يجب ألا تقل عن 8 أحرف"}), 400
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("UPDATE Users SET PasswordHash=%s, FailedLogins=0, LockedUntil=NULL WHERE UserID=%s",
                    (generate_password_hash(password), user_id))
        audit(cur, me['id'], 'ADMIN_RESET_PASSWORD', 'User', user_id)
        conn.commit()
        return jsonify({"message": "تم تعيين كلمة مرور جديدة"}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


@app.route('/api/admin/covers/generate', methods=['POST'])
@require_perm('books.edit')
def generate_missing_covers():
    """يولّد أغلفة الكتب التي لها ملف PDF بدون صورة غلاف (دفعة من 100 كتاب في كل نداء)."""
    conn, cur = _db()
    if not conn: return jsonify({"error": "خطأ قاعدة البيانات"}), 500
    try:
        cur.execute("""SELECT BookID, pdf_url FROM Books
                       WHERE (image_url IS NULL OR image_url='') AND pdf_url LIKE '%.pdf' LIMIT 100""")
        rows = cur.fetchall()
        done = failed = 0
        for r in rows:
            cover = cover_for_pdf_url(r['pdf_url'])
            if cover:
                cur.execute("UPDATE Books SET image_url=%s WHERE BookID=%s", (cover, r['BookID']))
                done += 1
            else:
                failed += 1
        cur.execute("""SELECT COUNT(*) AS n FROM Books WHERE (image_url IS NULL OR image_url='') AND pdf_url LIKE '%.pdf'""")
        remaining = cur.fetchone()['n']
        audit(cur, get_request_user()['id'], 'GEN_COVERS', 'Book', None, f"ok={done} fail={failed}")
        conn.commit()
        return jsonify({"generated": done, "failed": failed, "remaining": remaining}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cur.close(); conn.close()


if __name__ == '__main__':
    ensure_schema()
    seed_permissions()
    seed_categories()
    ensure_admin()
    backfill_qr_tokens()
    debug_mode = os.environ.get('FLASK_DEBUG', '0') == '1'
    app.run(host='0.0.0.0', port=5000, debug=debug_mode)