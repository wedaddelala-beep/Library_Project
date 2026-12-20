CREATE DATABASE IF NOT EXISTS AcademicLibrary CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE AcademicLibrary;
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS Activities (
  ActivityID int(11) NOT NULL AUTO_INCREMENT,
  Title varchar(255) NOT NULL,
  Description text DEFAULT NULL,
  ActivityDate timestamp NULL DEFAULT current_timestamp(),
  ImageUrl text DEFAULT NULL,
  Department varchar(150) DEFAULT NULL,
  PRIMARY KEY (ActivityID),
  KEY idx_act_date (ActivityDate)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS ActivityParticipation (
  ParticipationID int(11) NOT NULL AUTO_INCREMENT,
  ActivityID int(11) DEFAULT NULL,
  UserID int(11) NOT NULL,
  FullName varchar(150) NOT NULL,
  Email varchar(255) DEFAULT NULL,
  Talent varchar(200) DEFAULT NULL,
  Participation text DEFAULT NULL,
  ImageUrl text DEFAULT NULL,
  Status varchar(20) NOT NULL DEFAULT 'Pending',
  ReviewedBy int(11) DEFAULT NULL,
  ReviewedAt datetime DEFAULT NULL,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (ParticipationID),
  KEY idx_part_user (UserID),
  KEY idx_part_status (Status),
  KEY idx_part_activity (ActivityID),
  KEY fk_part_reviewer (ReviewedBy),
  CONSTRAINT fk_part_activity FOREIGN KEY (ActivityID) REFERENCES Activities (ActivityID) ON DELETE SET NULL,
  CONSTRAINT fk_part_reviewer FOREIGN KEY (ReviewedBy) REFERENCES Users (UserID) ON DELETE SET NULL,
  CONSTRAINT fk_part_user FOREIGN KEY (UserID) REFERENCES Users (UserID) ON DELETE CASCADE,
  CONSTRAINT chk_part_status CHECK (Status in ('Pending','Approved','Rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS AuditLog (
  LogID bigint(20) NOT NULL AUTO_INCREMENT,
  UserID int(11) DEFAULT NULL,
  Action varchar(60) NOT NULL,
  EntityType varchar(40) DEFAULT NULL,
  EntityID int(11) DEFAULT NULL,
  Details varchar(500) DEFAULT NULL,
  IPAddress varchar(64) DEFAULT NULL,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (LogID),
  KEY idx_audit_user (UserID),
  KEY idx_audit_action (Action),
  KEY idx_audit_time (CreatedAt),
  CONSTRAINT fk_audit_user FOREIGN KEY (UserID) REFERENCES Users (UserID) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS BookCopies (
  CopyID int(11) NOT NULL AUTO_INCREMENT,
  BookID int(11) NOT NULL,
  Barcode varchar(40) NOT NULL,
  State enum('سليم','تالف','مفقود') NOT NULL DEFAULT 'سليم',
  PRIMARY KEY (CopyID),
  UNIQUE KEY Barcode (Barcode),
  KEY BookID (BookID),
  CONSTRAINT BookCopies_ibfk_1 FOREIGN KEY (BookID) REFERENCES Books (BookID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS BookRatings (
  RatingID int(11) NOT NULL AUTO_INCREMENT,
  BookID int(11) NOT NULL,
  UserID int(11) NOT NULL,
  Rating tinyint(4) NOT NULL,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (RatingID),
  UNIQUE KEY uq_rating (BookID,UserID),
  KEY idx_rating_book (BookID),
  KEY fk_rate_user (UserID),
  CONSTRAINT fk_rate_book FOREIGN KEY (BookID) REFERENCES Books (BookID) ON DELETE CASCADE,
  CONSTRAINT fk_rate_user FOREIGN KEY (UserID) REFERENCES Users (UserID) ON DELETE CASCADE,
  CONSTRAINT chk_rating CHECK (Rating between 1 and 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Books (
  BookID int(11) NOT NULL AUTO_INCREMENT,
  ISBN varchar(50) DEFAULT NULL,
  Title varchar(255) NOT NULL,
  Author varchar(150) DEFAULT NULL,
  Department varchar(150) DEFAULT NULL,
  PublicationYear smallint(6) DEFAULT NULL,
  PublicationDate date DEFAULT NULL,
  image_url text DEFAULT NULL,
  UploadedBy int(11) DEFAULT NULL,
  IsApproved tinyint(1) NOT NULL DEFAULT 1,
  CategoryID int(11) DEFAULT NULL,
  IsAvailable tinyint(1) NOT NULL DEFAULT 1,
  UnavailableNote varchar(255) DEFAULT NULL,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  Location varchar(150) DEFAULT NULL,
  Copies int(11) NOT NULL DEFAULT 1,
  IsArchived tinyint(1) NOT NULL DEFAULT 0,
  OnHold tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (BookID),
  UNIQUE KEY ISBN (ISBN),
  KEY fk_books_uploader (UploadedBy),
  KEY idx_books_category (CategoryID),
  KEY idx_books_author (Author),
  KEY idx_books_dept (Department),
  KEY idx_books_title (Title),
  KEY idx_books_approved (IsApproved),
  CONSTRAINT fk_books_category FOREIGN KEY (CategoryID) REFERENCES Categories (CategoryID) ON DELETE SET NULL,
  CONSTRAINT fk_books_uploader FOREIGN KEY (UploadedBy) REFERENCES Users (UserID) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Categories (
  CategoryID int(11) NOT NULL AUTO_INCREMENT,
  Name varchar(150) NOT NULL,
  ImageUrl text DEFAULT NULL,
  SortOrder int(11) NOT NULL DEFAULT 0,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (CategoryID),
  UNIQUE KEY Name (Name),
  KEY idx_cat_order (SortOrder)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS GraduationProjects (
  ProjectID int(11) NOT NULL AUTO_INCREMENT,
  Title varchar(255) NOT NULL,
  Department varchar(150) NOT NULL,
  Students varchar(255) DEFAULT NULL,
  Supervisor varchar(150) DEFAULT NULL,
  Year varchar(10) DEFAULT NULL,
  Location varchar(150) DEFAULT NULL,
  ImageUrl text DEFAULT NULL,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (ProjectID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS LibraryProfile (
  ProfileID tinyint(4) NOT NULL,
  LibraryTitle varchar(255) NOT NULL DEFAULT 'منظومة إدارة المكتبة',
  HeroSubtitle varchar(500) DEFAULT NULL,
  UniversityAbout text DEFAULT NULL,
  LibraryAbout text DEFAULT NULL,
  Mission text DEFAULT NULL,
  Vision text DEFAULT NULL,
  WebsiteUrl varchar(500) DEFAULT NULL,
  UpdatedBy int(11) DEFAULT NULL,
  UpdatedAt timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (ProfileID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Loans (
  LoanID int(11) NOT NULL AUTO_INCREMENT,
  BookID int(11) NOT NULL,
  UserID int(11) NOT NULL,
  Status enum('Pending','Reserved','Borrowed','Returned','Cancelled','Rejected') NOT NULL,
  CreatedAt datetime NOT NULL,
  ReadyUntil datetime DEFAULT NULL,
  BorrowedAt datetime DEFAULT NULL,
  DueAt datetime DEFAULT NULL,
  ReturnedAt datetime DEFAULT NULL,
  Renewals int(11) NOT NULL DEFAULT 0,
  RemindedOn date DEFAULT NULL,
  CopyID int(11) DEFAULT NULL,
  Fine decimal(8,2) NOT NULL DEFAULT 0.00,
  FinePaid tinyint(1) NOT NULL DEFAULT 0,
  ExtendRequested tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (LoanID),
  KEY Status (Status,DueAt),
  KEY UserID (UserID),
  KEY BookID (BookID),
  CONSTRAINT Loans_ibfk_1 FOREIGN KEY (BookID) REFERENCES Books (BookID),
  CONSTRAINT Loans_ibfk_2 FOREIGN KEY (UserID) REFERENCES Users (UserID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Notifications (
  NotificationID int(11) NOT NULL AUTO_INCREMENT,
  UserID int(11) NOT NULL,
  Title varchar(200) NOT NULL,
  Body varchar(500) DEFAULT NULL,
  EntityType varchar(40) DEFAULT NULL,
  EntityID int(11) DEFAULT NULL,
  IsRead tinyint(1) NOT NULL DEFAULT 0,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (NotificationID),
  KEY idx_notif_user (UserID,IsRead),
  CONSTRAINT fk_notif_user FOREIGN KEY (UserID) REFERENCES Users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS PasswordResets (
  ResetID int(11) NOT NULL AUTO_INCREMENT,
  UserID int(11) NOT NULL,
  CodeHash varchar(64) NOT NULL,
  ExpiresAt datetime NOT NULL,
  Attempts int(11) NOT NULL DEFAULT 0,
  Used tinyint(1) NOT NULL DEFAULT 0,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (ResetID),
  KEY idx_reset_user (UserID),
  CONSTRAINT fk_reset_user FOREIGN KEY (UserID) REFERENCES Users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS RolePermissions (
  RoleID int(11) NOT NULL,
  PermKey varchar(60) NOT NULL,
  Allowed tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (RoleID,PermKey),
  CONSTRAINT fk_roleperm_role FOREIGN KEY (RoleID) REFERENCES Roles (RoleID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Roles (
  RoleID int(11) NOT NULL AUTO_INCREMENT,
  RoleName varchar(50) NOT NULL,
  Description varchar(255) DEFAULT NULL,
  PRIMARY KEY (RoleID),
  UNIQUE KEY RoleName (RoleName)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Settings (
  SettingKey varchar(60) NOT NULL,
  SettingValue varchar(255) NOT NULL,
  PRIMARY KEY (SettingKey)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS StaffProfiles (
  UserID int(11) NOT NULL,
  JobTitle varchar(120) DEFAULT NULL,
  Phone varchar(30) DEFAULT NULL,
  Department varchar(150) DEFAULT NULL,
  HiredAt date DEFAULT NULL,
  Notes varchar(500) DEFAULT NULL,
  UpdatedAt timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (UserID),
  CONSTRAINT fk_staff_user FOREIGN KEY (UserID) REFERENCES Users (UserID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Users (
  UserID int(11) NOT NULL AUTO_INCREMENT,
  Username varchar(100) NOT NULL,
  PasswordHash varchar(255) NOT NULL,
  Email varchar(255) NOT NULL,
  RoleID int(11) NOT NULL,
  CreatedAt timestamp NULL DEFAULT current_timestamp(),
  IsActive tinyint(1) NOT NULL DEFAULT 1,
  FailedLogins int(11) NOT NULL DEFAULT 0,
  LockedUntil datetime DEFAULT NULL,
  LastLoginAt datetime DEFAULT NULL,
  QrToken varchar(64) DEFAULT NULL,
  AvatarUrl text DEFAULT NULL,
  PushToken varchar(200) DEFAULT NULL,
  PRIMARY KEY (UserID),
  UNIQUE KEY Email (Email),
  UNIQUE KEY QrToken (QrToken),
  KEY idx_users_role (RoleID),
  CONSTRAINT fk_users_roles FOREIGN KEY (RoleID) REFERENCES Roles (RoleID),
  CONSTRAINT chk_users_email CHECK (Email like '%_@_%._%')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS Submissions (
  SubmissionID INT AUTO_INCREMENT PRIMARY KEY, UserID INT NOT NULL, Kind ENUM('book','project') NOT NULL,
  Title VARCHAR(255) NOT NULL, Author VARCHAR(150) NULL, Department VARCHAR(150) NULL, IssueDate VARCHAR(20) NULL, CoverUrl TEXT NULL,
  Status ENUM('Pending','Approved','Rejected','Delivered') NOT NULL DEFAULT 'Pending', CreatedAt DATETIME NOT NULL,
  FOREIGN KEY (UserID) REFERENCES Users(UserID)
) ENGINE=InnoDB;
SET FOREIGN_KEY_CHECKS = 1;

DROP TRIGGER IF EXISTS trg_book_copy;
CREATE TRIGGER trg_book_copy AFTER INSERT ON Books FOR EACH ROW
  INSERT INTO BookCopies (BookID, Barcode) SELECT NEW.BookID, CONCAT('ZU-', NEW.BookID, '-1') FROM DUAL WHERE NEW.Copies > 0;

INSERT IGNORE INTO Roles (RoleID, RoleName, Description) VALUES (1,'Admin','مدير النظام');
INSERT IGNORE INTO Roles (RoleID, RoleName, Description) VALUES (2,'Librarian','أمين المكتبة');
INSERT IGNORE INTO Roles (RoleID, RoleName, Description) VALUES (3,'Student','طالب');
INSERT IGNORE INTO Settings (SettingKey, SettingValue) VALUES ('fine_per_day','0.50');
INSERT IGNORE INTO LibraryProfile (ProfileID, LibraryTitle, HeroSubtitle, UniversityAbout, LibraryAbout, Mission, Vision, WebsiteUrl, UpdatedBy, UpdatedAt) VALUES (1,'منظومة لإدارة مكتبة كلية العلوم - جامعة الزنتان','كلية العلوم - جامعة الزنتان',NULL,NULL,NULL,NULL,'https://uoz.edu.ly',NULL,'2026-12-13 13:45:46');
INSERT IGNORE INTO Categories (Name, SortOrder) VALUES ('الجيولوجيا',1),('الرياضيات',2),('التاريخ',3),('الجغرافيا',4),('الفيزياء',5),('الكيمياء',6),('علم البيئة',7),('الأحياء',8),('التربية الإسلامية',9),('اللغة العربية',10),('الحاسوب',11),('الإحصاء',12),('اللغة الإنجليزية',13);