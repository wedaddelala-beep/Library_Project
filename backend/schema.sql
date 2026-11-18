-- ============================================================================
-- منظومة المكتبة الأكاديمية - جامعة الزنتان كلية العلوم
-- نسخة مطوّرة: بطاقات QR للأعضاء + الصلاحيات + سجل التدقيق + الأمان
-- يتطلب MySQL 8.0.16+ (أو MariaDB 10.4+) لدعم قيود CHECK
-- ============================================================================

CREATE DATABASE IF NOT EXISTS AcademicLibrary CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE AcademicLibrary;

-- ----------------------------------------------------------------------------
-- 1) الأدوار (الصلاحيات تُطبَّق في الخادم بحسب هذا الجدول)
--    Admin     : كل الصلاحيات + الاطلاع على الطلبة والموظفين وبطاقات QR + إنشاء حسابات الموظفين + سجل التدقيق
--    Librarian : (واجهة الموظف) إضافة/تعديل الكتب والمشاريع والأنشطة وفق جدول RolePermissions
--                ولا يرى قائمة الطلبة أو الموظفين أو بطاقات QR (للمدير فقط)
--    Student   : تصفح، تنزيل، بطاقة QR خاصة، رفع (بانتظار الموافقة)
-- ----------------------------------------------------------------------------
CREATE TABLE Roles (
    RoleID INT AUTO_INCREMENT PRIMARY KEY,
    RoleName VARCHAR(50) NOT NULL UNIQUE,
    Description VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE Users (
    UserID INT AUTO_INCREMENT PRIMARY KEY,
    Username VARCHAR(100) NOT NULL,                 -- اسم العرض (قد يتكرر)، الدخول يتم بالبريد
    PasswordHash VARCHAR(255) NOT NULL,
    Email VARCHAR(255) NOT NULL UNIQUE,
    RoleID INT NOT NULL,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    IsActive BOOLEAN NOT NULL DEFAULT TRUE,
    FailedLogins INT NOT NULL DEFAULT 0,            -- حماية من تخمين كلمات المرور
    LockedUntil DATETIME NULL,
    LastLoginAt DATETIME NULL,
    QrToken VARCHAR(64) NULL UNIQUE,                -- سرّ بطاقة QR الخاصة بالعضو
    AvatarUrl TEXT NULL,                              -- صورة شخصية اختيارية للعضو
    CONSTRAINT fk_users_roles FOREIGN KEY (RoleID) REFERENCES Roles(RoleID),
    CONSTRAINT chk_users_email CHECK (Email LIKE '%_@_%._%'),
    INDEX idx_users_role (RoleID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2) أقسام الكتب (يديرها الموظفون، الصورة اختيارية) + الكتب
-- ----------------------------------------------------------------------------
CREATE TABLE Categories (
    CategoryID INT AUTO_INCREMENT PRIMARY KEY,
    Name VARCHAR(150) NOT NULL UNIQUE,
    ImageUrl TEXT NULL,
    SortOrder INT NOT NULL DEFAULT 0,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_cat_order (SortOrder)
) ENGINE=InnoDB;

CREATE TABLE Books (
    BookID INT AUTO_INCREMENT PRIMARY KEY,
    ISBN VARCHAR(50) UNIQUE,
    Title VARCHAR(255) NOT NULL,
    Author VARCHAR(150),
    Department VARCHAR(150),
    PublicationYear SMALLINT,
    PublicationDate DATE NULL,
    DownloadsCount INT NOT NULL DEFAULT 0,
    pdf_url TEXT NULL,
    image_url TEXT NULL,
    UploadedBy INT NULL,
    IsApproved BOOLEAN NOT NULL DEFAULT TRUE,
    CategoryID INT NULL,
    IsAvailable BOOLEAN NOT NULL DEFAULT TRUE,        -- الأدمن يجعله غير متاح (معار/قيد الصيانة...)
    UnavailableNote VARCHAR(255) NULL,                -- سبب عدم التوفر يظهر للطالب
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_books_uploader FOREIGN KEY (UploadedBy) REFERENCES Users(UserID) ON DELETE SET NULL,
    CONSTRAINT fk_books_category FOREIGN KEY (CategoryID) REFERENCES Categories(CategoryID) ON DELETE SET NULL,
    CONSTRAINT chk_books_downloads CHECK (DownloadsCount >= 0),
    INDEX idx_books_category (CategoryID),
    INDEX idx_books_author (Author),
    INDEX idx_books_dept (Department),
    INDEX idx_books_title (Title),
    INDEX idx_books_approved (IsApproved)
) ENGINE=InnoDB;

CREATE TABLE GraduationProjects (
    ProjectID INT AUTO_INCREMENT PRIMARY KEY,
    Title VARCHAR(255) NOT NULL,
    Department VARCHAR(150),
    Students VARCHAR(255),
    Supervisor VARCHAR(150),
    Year VARCHAR(30),
    pdf_url TEXT,
    image_url TEXT,
    UploadedBy INT NULL,
    IsApproved BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_proj_uploader FOREIGN KEY (UploadedBy) REFERENCES Users(UserID) ON DELETE SET NULL,
    INDEX idx_proj_dept (Department),
    INDEX idx_proj_approved (IsApproved)
) ENGINE=InnoDB;

CREATE TABLE Activities (
    ActivityID INT AUTO_INCREMENT PRIMARY KEY,
    Title VARCHAR(255) NOT NULL,
    Description TEXT,
    ActivityDate TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ImageUrl TEXT NULL,
    Department VARCHAR(150) NULL
) ENGINE=InnoDB;

CREATE TABLE BookDownloads (
    DownloadID INT AUTO_INCREMENT PRIMARY KEY,
    BookID INT NOT NULL,
    BookTitle VARCHAR(255),
    UserID INT NULL,
    DownloadedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_dl_user (UserID),
    INDEX idx_dl_book (BookID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3) سجل التدقيق (من فعل ماذا ومتى) - مهم للأمان والمتابعة
-- ----------------------------------------------------------------------------
CREATE TABLE AuditLog (
    LogID BIGINT AUTO_INCREMENT PRIMARY KEY,
    UserID INT NULL,
    Action VARCHAR(60) NOT NULL,
    EntityType VARCHAR(40) NULL,
    EntityID INT NULL,
    Details VARCHAR(500) NULL,
    IPAddress VARCHAR(64) NULL,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_user (UserID),
    INDEX idx_audit_action (Action),
    INDEX idx_audit_time (CreatedAt)
) ENGINE=InnoDB;

-- أكواد التحقق بالبريد (تغيير/استعادة كلمة المرور) - تُخزَّن مشفّرة وتنتهي بعد 10 دقائق
CREATE TABLE PasswordResets (
    ResetID INT AUTO_INCREMENT PRIMARY KEY,
    UserID INT NOT NULL,
    CodeHash VARCHAR(64) NOT NULL,
    ExpiresAt DATETIME NOT NULL,
    Attempts INT NOT NULL DEFAULT 0,
    Used BOOLEAN NOT NULL DEFAULT FALSE,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_reset_user (UserID)
) ENGINE=InnoDB;

-- إعدادات النظام (مثل شرط: كتاب مقابل كتاب)
CREATE TABLE Settings (
    SettingKey VARCHAR(60) PRIMARY KEY,
    SettingValue VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

-- بيانات واجهة الضيف والتعريف بالمكتبة التي يديرها مدير النظام
CREATE TABLE LibraryProfile (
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
) ENGINE=InnoDB;

INSERT INTO LibraryProfile (ProfileID, LibraryTitle, HeroSubtitle, WebsiteUrl)
VALUES (1, 'مكتبة جامعة الزنتان', 'كلية العلوم - جامعة الزنتان', 'https://uoz.edu.ly');

-- ----------------------------------------------------------------------------
-- 3-ب) جداول الميزات الجديدة: الإشعارات + تقييم الكتب + المفضلة
-- ----------------------------------------------------------------------------
CREATE TABLE Notifications (
    NotificationID INT AUTO_INCREMENT PRIMARY KEY,
    UserID INT NOT NULL,
    Title VARCHAR(200) NOT NULL,
    Body VARCHAR(500) NULL,
    EntityType VARCHAR(40) NULL,
    EntityID INT NULL,
    IsRead BOOLEAN NOT NULL DEFAULT FALSE,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_user (UserID, IsRead)
) ENGINE=InnoDB;

CREATE TABLE BookRatings (
    RatingID INT AUTO_INCREMENT PRIMARY KEY,
    BookID INT NOT NULL,
    UserID INT NOT NULL,
    Rating TINYINT NOT NULL,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rating (BookID, UserID),
    INDEX idx_rating_book (BookID),
    CONSTRAINT chk_rating CHECK (Rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE Favorites (
    UserID INT NOT NULL,
    BookID INT NOT NULL,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (UserID, BookID)
) ENGINE=InnoDB;

-- طلبات المشاركة في الأنشطة والمسابقات (موافقة الإدارة تُرسل إشعاراً للطالب)
CREATE TABLE ActivityParticipation (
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
    CONSTRAINT chk_part_status CHECK (Status IN ('Pending','Approved','Rejected')),
    INDEX idx_part_user (UserID),
    INDEX idx_part_status (Status),
    INDEX idx_part_activity (ActivityID)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3-ب2) واجهة الموظفين: بيانات الموظف الوظيفية + جدول صلاحيات الأدوار
-- ----------------------------------------------------------------------------
CREATE TABLE StaffProfiles (
    UserID INT PRIMARY KEY,
    JobTitle VARCHAR(120) NULL,
    Phone VARCHAR(30) NULL,
    Department VARCHAR(150) NULL,
    HiredAt DATE NULL,
    Notes VARCHAR(500) NULL,
    UpdatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_staff_user FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE RolePermissions (
    RoleID INT NOT NULL,
    PermKey VARCHAR(60) NOT NULL,          -- مثل books.add / books.edit / projects.add / activities.manage
    Allowed BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (RoleID, PermKey),
    CONSTRAINT fk_roleperm_role FOREIGN KEY (RoleID) REFERENCES Roles(RoleID) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3-ج) مفاتيح أجنبية (سلامة البيانات): حذف المستخدم/الكتاب ينظّف السجلات التابعة تلقائياً
-- ----------------------------------------------------------------------------
ALTER TABLE BookRatings   ADD CONSTRAINT fk_rate_book  FOREIGN KEY (BookID) REFERENCES Books(BookID) ON DELETE CASCADE,
                          ADD CONSTRAINT fk_rate_user  FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE CASCADE;
ALTER TABLE Favorites     ADD CONSTRAINT fk_fav_book   FOREIGN KEY (BookID) REFERENCES Books(BookID) ON DELETE CASCADE,
                          ADD CONSTRAINT fk_fav_user   FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE CASCADE;
ALTER TABLE Notifications ADD CONSTRAINT fk_notif_user FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE CASCADE;
ALTER TABLE PasswordResets ADD CONSTRAINT fk_reset_user FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE CASCADE;
ALTER TABLE BookDownloads ADD CONSTRAINT fk_dl_user    FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE SET NULL;  -- BookID بلا مفتاح: يبقى السجل التاريخي بعد حذف الكتاب
ALTER TABLE ActivityParticipation
    ADD CONSTRAINT fk_part_user     FOREIGN KEY (UserID)     REFERENCES Users(UserID)         ON DELETE CASCADE,
    ADD CONSTRAINT fk_part_activity FOREIGN KEY (ActivityID) REFERENCES Activities(ActivityID) ON DELETE SET NULL,
    ADD CONSTRAINT fk_part_reviewer FOREIGN KEY (ReviewedBy) REFERENCES Users(UserID)         ON DELETE SET NULL;
ALTER TABLE AuditLog      ADD CONSTRAINT fk_audit_user FOREIGN KEY (UserID) REFERENCES Users(UserID) ON DELETE SET NULL;
ALTER TABLE Activities    ADD INDEX idx_act_date (ActivityDate);

-- ----------------------------------------------------------------------------
-- 4) بيانات أولية
-- ----------------------------------------------------------------------------
INSERT INTO Roles (RoleName, Description) VALUES
('Admin', 'مدير النظام'),
('Librarian', 'أمين المكتبة'),
('Student', 'طالب');

INSERT INTO Categories (Name, SortOrder) VALUES
('الروايات والقصص الأدبية', 0),
('الديانة الإسلامية', 1),
('التنمية البشرية وتطوير الذات', 2),
('التاريخ', 3),
('الفقه الإسلامي', 4),
('الأدب', 5),
('تفسير القرآن الكريم', 6),
('العقيدة الإسلامية', 7),
('علم الفلسفة والمنطق', 8),
('الثقافة', 9),
('سير وتراجم وحياة الأعلام من الناس', 10),
('السيرة النبوية محمد صلى الله عليه وسلم', 11),
('علم النفس', 12),
('الفلسفة الإسلامية', 13),
('تعليم اللغة الانجليزية English', 14),
('الأدب العربي', 15),
('اللغة العربية', 16),
('علوم القرآن الكريم والسنة النبوية', 17),
('علوم سياسية وإستراتيجية', 18),
('التأريخ', 19),
('التزكية', 20),
('المصاحف الشريفة', 21),
('الهندسة', 22),
('الشعر والشعراء', 23),
('التربية والتعليم', 24),
('كتب إسلامية', 25),
('كتب علمية', 26),
('علوم الفلك', 27),
('ثقافة عامة', 28),
('دراسات عليا', 29),
('أبحاث علمية', 30),
('مجلات علمية', 31),
('أوراق بحثية', 32),
('المزيد من أقسام الكتب', 33);

INSERT INTO Settings (SettingKey, SettingValue) VALUES ('require_upload_for_download','0');

-- حسابات تجريبية جاهزة (غيّر كلمات المرور بعد أول دخول، ولا تتركها في النسخة النهائية)
--   الأدمن : admin@zentan.edu.ly   / Admin@12345
--   الطالب : student@zentan.edu.ly / Student@12345
INSERT INTO Users (Username, PasswordHash, Email, RoleID) VALUES
('مدير النظام', 'pbkdf2:sha256:1000000$03ZVRDWnifWcEZ48$a7baa790a1d536340f8e631e137f89da7a49c1d55cab2c44a3150268cd7135b6', 'admin@zentan.edu.ly', (SELECT RoleID FROM Roles WHERE RoleName='Admin')),
('طالب تجريبي', 'pbkdf2:sha256:1000000$0Em8y67VMdjEOQC2$c0e322b8ea54081a44bab51b25c9c1c9e31da69b5776dec0133e991c3217b7a1', 'student@zentan.edu.ly', (SELECT RoleID FROM Roles WHERE RoleName='Student'));

-- حساب موظف تجريبي (واجهة الموظف بالبيج والذهبي) - غيّر كلمة المرور أو احذفه في النسخة النهائية
--   الموظف : staff@zentan.edu.ly   / Staff@12345
INSERT INTO Users (Username, PasswordHash, Email, RoleID) VALUES
('أمين المكتبة التجريبي', 'pbkdf2:sha256:1000000$4TnxvHzhK1TfFYiS$57d4317324525c2e5c200962142cd53c866b9a9cdd3d6d49eaf4b692ea51da4e', 'staff@zentan.edu.ly', (SELECT RoleID FROM Roles WHERE RoleName='Librarian'));
INSERT INTO StaffProfiles (UserID, JobTitle, Department)
SELECT UserID, 'أمين مكتبة', 'المكتبة المركزية' FROM Users WHERE Email='staff@zentan.edu.ly';

-- صلاحيات أمين المكتبة الافتراضية (المدير يعدّلها من لوحته)
INSERT INTO RolePermissions (RoleID, PermKey, Allowed)
SELECT r.RoleID, p.k, p.a FROM Roles r JOIN (
    SELECT 'books.add' k, 1 a UNION ALL SELECT 'books.edit', 1 UNION ALL SELECT 'projects.add', 1
    UNION ALL SELECT 'projects.edit', 1 UNION ALL SELECT 'activities.manage', 1 UNION ALL SELECT 'categories.manage', 1
    UNION ALL SELECT 'uploads.approve', 1 UNION ALL SELECT 'participation.review', 1
    UNION ALL SELECT 'items.delete', 0 UNION ALL SELECT 'reports.books', 1
) p WHERE r.RoleName='Librarian';

-- ملاحظة: حساب المدير الأول يُنشأ تلقائياً عند تشغيل app.py من المتغيرات
--   ADMIN_EMAIL و ADMIN_PASSWORD (لا تُخزَّن كلمات مرور داخل ملف SQL).

-- ----------------------------------------------------------------------------
-- 5) مستخدم قاعدة بيانات بأقل الصلاحيات (بدلاً من root)
--    غيّر كلمة المرور ثم ضعها في متغير البيئة DB_PASSWORD
-- ----------------------------------------------------------------------------
CREATE USER IF NOT EXISTS 'library_app'@'localhost' IDENTIFIED BY 'ChangeMe_Strong#2026';
GRANT SELECT, INSERT, UPDATE, DELETE ON AcademicLibrary.* TO 'library_app'@'localhost';
-- (لا يملك CREATE/DROP/ALTER) ولا يستطيع تعديل بنية القاعدة
FLUSH PRIVILEGES;

-- ----------------------------------------------------------------------------
-- 6) كتب المكتبة المركزية (1154 كتاباً من ملف الإكسل) مع القسم المستنتج من رقم ديوي
--    ملفات PDF تُرفع لاحقاً من لوحة المدير (تعديل الكتاب)
-- ----------------------------------------------------------------------------
USE AcademicLibrary;