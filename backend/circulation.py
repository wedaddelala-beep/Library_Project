"""الإعارة والحجز والتنبيهات في منظومة لإدارة مكتبة كلية العلوم - جامعة الزنتان."""
import io
import json
import threading
import time
import urllib.request
from datetime import datetime, timedelta
from flask import request, jsonify, send_file

LOAN_DAYS, HOLD_HOURS, MAX_ACTIVE = 14, 48, 3


def register(app, core):
    db, auth, me_, now = core['_db'], core['require_auth'], core['get_request_user'], core['utcnow']
    base_notify, audit, STAFF = core['notify_user'], core['audit'], core['STAFF_ROLES']
    RATE = "(SELECT CAST(SettingValue AS DECIMAL(8,2)) FROM Settings WHERE SettingKey='fine_per_day')"

    def send_out(email, token, title, body):
        core['send_email'](email, title, body)

    def notify(cur, user_id, title, body='', *entity):
        base_notify(cur, user_id, title, body, *entity)
        u = one(cur, 'SELECT Email, PushToken FROM Users WHERE UserID=%s', user_id)
        if u:
            threading.Thread(target=send_out, args=(u['Email'], u['PushToken'], title, body), daemon=True).start()

    def recount(cur, book_id):
        cur.execute("UPDATE Books SET Copies=(SELECT COUNT(*) FROM BookCopies WHERE BookID=%s AND State='سليم') "
                    "WHERE BookID=%s", (book_id, book_id))
    last = {'t': 0}
    SELECT = '''SELECT IF(l.Status='Borrowed', GREATEST(DATEDIFF(UTC_DATE(), l.DueAt),0)*''' + RATE + ''', l.Fine) fine,
        l.FinePaid, l.ExtendRequested, (SELECT Barcode FROM BookCopies c WHERE c.CopyID=l.CopyID) Barcode, l.LoanID id, l.BookID, b.Title, l.UserID, u.Username, u.Email, l.Status, l.ReadyUntil,
        l.BorrowedAt, l.DueAt, l.ReturnedAt, (l.Status='Borrowed' AND l.DueAt < UTC_TIMESTAMP()) overdue
        FROM Loans l JOIN Books b ON b.BookID=l.BookID JOIN Users u ON u.UserID=l.UserID '''

    class Refuse(Exception):
        pass

    def one(cur, sql, *args):
        cur.execute(sql, args)
        rows = cur.fetchall()
        return rows[0] if rows else None

    def free_copies(cur, book_id):
        book = one(cur, 'SELECT Title, Copies, IsAvailable FROM Books WHERE BookID=%s AND IsApproved=1 FOR UPDATE', book_id)
        if not book:
            raise Refuse('الكتاب غير موجود')
        used = one(cur, "SELECT COUNT(*) n FROM Loans WHERE BookID=%s AND (Status='Borrowed' "
                        "OR (Status='Reserved' AND ReadyUntil IS NOT NULL))", book_id)['n']
        return book['Copies'] - used, book['Title']

    def require_open(cur, book_id):
        book = one(cur, 'SELECT IsAvailable, OnHold FROM Books WHERE BookID=%s AND IsArchived=0', book_id)
        if not book or not book['IsAvailable'] or book['OnHold']:
            raise Refuse('الكتاب محجوز من إدارة المكتبة ولا يمكن استعارته')

    def promote(cur, book_id):
        free, title = free_copies(cur, book_id)
        cur.execute("SELECT LoanID, UserID FROM Loans WHERE BookID=%s AND Status='Reserved' "
                    "AND ReadyUntil IS NULL ORDER BY LoanID", (book_id,))
        for r in cur.fetchall()[:max(free, 0)]:
            cur.execute('UPDATE Loans SET ReadyUntil=%s WHERE LoanID=%s', (now() + timedelta(hours=HOLD_HOURS), r['LoanID']))
            notify(cur, r['UserID'], 'كتابك المحجوز جاهز', f'استلم «{title}» خلال {HOLD_HOURS} ساعة.', 'loan', r['LoanID'])

    def notify_staff(cur, title, body):
        cur.execute("SELECT u.UserID FROM Users u JOIN Roles r ON r.RoleID=u.RoleID "
                    "WHERE r.RoleName IN ('Admin','Librarian') AND u.IsActive=1")
        for s in cur.fetchall():
            notify(cur, s['UserID'], title, body, 'loan')

    @app.before_request
    def sweep():
        if not request.path.startswith('/api/') or time.time() - last['t'] < 600:
            return
        last['t'] = time.time()
        conn, cur = db()
        if not conn:
            return
        try:
            cur.execute("SELECT LoanID, BookID FROM Loans WHERE Status='Reserved' AND ReadyUntil < %s", (now(),))
            for r in cur.fetchall():
                cur.execute("UPDATE Loans SET Status='Cancelled' WHERE LoanID=%s", (r['LoanID'],))
                try:
                    promote(cur, r['BookID'])
                except Refuse:
                    pass
            cur.execute(SELECT + "WHERE l.Status='Borrowed' AND l.DueAt < %s AND (l.RemindedOn IS NULL "
                        "OR l.RemindedOn < %s) FOR UPDATE", (now() + timedelta(days=1), now().date()))
            for r in cur.fetchall():
                late = r['DueAt'] < now()
                text = f"«{r['Title']}» موعد إرجاعه {r['DueAt']:%Y-%m-%d}."
                notify(cur, r['UserID'], 'تأخرت في إرجاع كتاب' if late else 'اقترب موعد الإرجاع', text, 'loan', r['id'])
                if late:
                    notify_staff(cur, 'كتاب متأخر', f"{r['Username']}: {text}")
                cur.execute('UPDATE Loans SET RemindedOn=%s WHERE LoanID=%s', (now().date(), r['id']))
            cur.execute('SELECT DISTINCT p.UserID, a.ActivityID, a.Title, a.ActivityDate FROM ActivityParticipation p '
                        'JOIN Activities a ON a.ActivityID=p.ActivityID WHERE p.UserID IS NOT NULL '
                        'AND a.ActivityDate BETWEEN %s AND %s', (now(), now() + timedelta(hours=48)))
            for r in cur.fetchall():
                title = f"تذكير بنشاط: {r['Title']}"[:200]
                if not one(cur, 'SELECT 1 x FROM Notifications WHERE UserID=%s AND Title=%s LIMIT 1', r['UserID'], title):
                    notify(cur, r['UserID'], title, f"موعد النشاط {r['ActivityDate']:%Y-%m-%d %H:%M}.", 'activity', r['ActivityID'])
            conn.commit()
        except Exception as e:
            conn.rollback()
            print('تعذر فحص الإعارات:', e)
        finally:
            cur.close(); conn.close()

    def run(work):
        conn, cur = db()
        if not conn:
            return jsonify(error='خطأ قاعدة البيانات'), 500
        try:
            result = work(cur)
            conn.commit()
            return jsonify(result)
        except Refuse as e:
            conn.rollback()
            return jsonify(error=str(e)), 400
        except Exception as e:
            conn.rollback()
            print(e)
            return jsonify(error='تعذر تنفيذ العملية'), 500
        finally:
            cur.close(); conn.close()

    def check_student(cur, user_id, book_id):
        one(cur, 'SELECT UserID FROM Users WHERE UserID=%s FOR UPDATE', user_id)
        cur.execute("SELECT BookID, Status, DueAt FROM Loans WHERE UserID=%s AND Status IN ('Pending','Reserved','Borrowed')", (user_id,))
        rows = cur.fetchall()
        if any(r['Status'] == 'Borrowed' and r['DueAt'] < now() for r in rows):
            raise Refuse('يوجد كتاب متأخر، يجب إرجاعه أولاً')
        if one(cur, 'SELECT 1 x FROM Loans WHERE UserID=%s AND Fine>0 AND FinePaid=0 LIMIT 1', user_id):
            raise Refuse('توجد غرامة غير مسددة')
        if any(r['BookID'] == book_id for r in rows):
            raise Refuse('الكتاب محجوز أو مستعار مسبقاً')
        if len(rows) >= MAX_ACTIVE:
            raise Refuse(f'الحد الأقصى {MAX_ACTIVE} كتب')

    @app.route('/api/loans', methods=['GET'])
    @auth()
    def loans():
        me = me_()
        def work(cur):
            if me['role'] in STAFF:
                cur.execute(SELECT + 'ORDER BY overdue DESC, l.LoanID DESC LIMIT 500')
            else:
                cur.execute(SELECT + 'WHERE l.UserID=%s ORDER BY l.LoanID DESC', (me['id'],))
            return core['serialize'](cur.fetchall())
        return run(work)

    @app.route('/api/books/<int:book_id>/reserve', methods=['POST'])
    @auth('Student')
    def reserve(book_id):
        me = me_()
        def work(cur):
            require_open(cur, book_id)
            check_student(cur, me['id'], book_id)
            _, title = free_copies(cur, book_id)
            cur.execute("INSERT INTO Loans (BookID, UserID, Status, CreatedAt) VALUES (%s,%s,'Pending',%s)",
                        (book_id, me['id'], now()))
            notify_staff(cur, 'طلب استعارة جديد', f"{me['name']}: «{title}»")
            return {'message': 'أُرسل طلبك، وسيصلك إشعار بالموافقة أو الرفض'}
        return run(work)

    @app.route('/api/loans/lend', methods=['POST'])
    @auth(*STAFF)
    def lend():
        data = request.get_json() or {}
        def work(cur):
            qr = (data.get('qr') or '').strip().replace(core['QR_PREFIX'], '')
            user = one(cur, 'SELECT UserID FROM Users WHERE (QrToken=%s OR Email=%s) AND IsActive=1',
                       qr or None, (data.get('email') or '').strip().lower())
            if not user:
                raise Refuse('لم يتم العثور على الطالب')
            uid, book_id = user['UserID'], int(data.get('book_id') or 0)
            code = (data.get('barcode') or '').strip()
            if code:
                found = one(cur, 'SELECT BookID FROM BookCopies WHERE Barcode=%s', code)
                if not found:
                    raise Refuse('باركود غير معروف')
                book_id = found['BookID']
            held = one(cur, "SELECT LoanID, ReadyUntil FROM Loans WHERE UserID=%s AND BookID=%s AND Status IN ('Pending','Reserved')", uid, book_id)
            if not held:
                check_student(cur, uid, book_id)
            require_open(cur, book_id)
            free, title = free_copies(cur, book_id)
            if free < 1 and not (held and held['ReadyUntil']):
                raise Refuse('لا توجد نسخة متاحة')
            copy = one(cur, "SELECT CopyID FROM BookCopies c WHERE BookID=%s AND State='سليم' AND (%s='' OR Barcode=%s) "
                            "AND NOT EXISTS (SELECT 1 FROM Loans l WHERE l.CopyID=c.CopyID AND l.Status='Borrowed') LIMIT 1",
                       book_id, code, code)
            if not copy:
                raise Refuse('هذه النسخة غير متاحة')
            due = now() + timedelta(days=LOAN_DAYS)
            if held:
                loan_id = held['LoanID']
            else:
                cur.execute("INSERT INTO Loans (BookID, UserID, Status, CreatedAt) VALUES (%s,%s,'Reserved',%s)", (book_id, uid, now()))
                loan_id = cur.lastrowid
            cur.execute("UPDATE Loans SET Status='Borrowed', BorrowedAt=%s, DueAt=%s, CopyID=%s WHERE LoanID=%s", (now(), due, copy['CopyID'], loan_id))
            notify(cur, uid, 'تمت الاستعارة', f'«{title}» يُرجع قبل {due:%Y-%m-%d}.', 'loan', loan_id)
            audit(cur, me_()['id'], 'LEND', 'Loan', loan_id)
            return {'message': 'تم تسليم الكتاب'}
        return run(work)

    @app.route('/api/loans/<int:loan_id>/<action>', methods=['POST'])
    @auth()
    def loan_action(loan_id, action):
        me = me_()
        staff = me['role'] in STAFF
        def work(cur):
            r = one(cur, SELECT + 'WHERE l.LoanID=%s FOR UPDATE', loan_id)
            if not r or (not staff and r['UserID'] != me['id']):
                raise Refuse('السجل غير موجود')
            if action == 'return' and staff and r['Status'] == 'Borrowed':
                cur.execute("UPDATE Loans SET Status='Returned', ReturnedAt=%s, Fine=GREATEST(DATEDIFF(%s, DueAt),0)*"
                            + RATE + " WHERE LoanID=%s", (now(), now(), loan_id))
                state = (request.get_json(silent=True) or {}).get('condition')
                if state in ('تالف', 'مفقود'):
                    cur.execute('UPDATE BookCopies SET State=%s WHERE CopyID=(SELECT CopyID FROM Loans WHERE LoanID=%s)', (state, loan_id))
                    recount(cur, r['BookID'])
            elif action == 'pay' and staff and r['Status'] == 'Returned':
                cur.execute('UPDATE Loans SET FinePaid=1 WHERE LoanID=%s', (loan_id,))
                promote(cur, r['BookID'])
            elif action == 'approve' and staff and r['Status'] == 'Pending':
                require_open(cur, r['BookID'])
                free, title = free_copies(cur, r['BookID'])
                if free < 1:
                    raise Refuse('لا توجد نسخة متاحة حالياً')
                cur.execute("UPDATE Loans SET Status='Reserved', ReadyUntil=%s WHERE LoanID=%s",
                            (now() + timedelta(hours=HOLD_HOURS), loan_id))
                notify(cur, r['UserID'], 'تمت الموافقة على طلبك', f'«{title}» محجوز لك، استلمه خلال {HOLD_HOURS} ساعة.', 'loan', loan_id)
            elif action == 'reject' and staff and r['Status'] == 'Pending':
                cur.execute("UPDATE Loans SET Status='Rejected' WHERE LoanID=%s", (loan_id,))
                notify(cur, r['UserID'], 'تم رفض طلبك', f"طلب استعارة «{r['Title']}» لم تتم الموافقة عليه.", 'loan', loan_id)
            elif action == 'cancel' and r['Status'] in ('Pending', 'Reserved'):
                cur.execute("UPDATE Loans SET Status='Cancelled' WHERE LoanID=%s", (loan_id,))
                promote(cur, r['BookID'])
            elif action == 'extend' and not staff and r['Status'] == 'Borrowed' and not r['overdue']:
                cur.execute('UPDATE Loans SET ExtendRequested=1 WHERE LoanID=%s', (loan_id,))
                notify_staff(cur, 'طلب تمديد استعارة', f"{r['Username']}: «{r['Title']}»")
            elif action == 'setdue' and staff and r['Status'] == 'Borrowed':
                try:
                    due = datetime.strptime((request.get_json() or {}).get('date', ''), '%Y-%m-%d').replace(hour=21)
                except ValueError:
                    raise Refuse('اكتب التاريخ بالصيغة 2027-01-31')
                if due <= now():
                    raise Refuse('يجب أن يكون التاريخ في المستقبل')
                cur.execute('UPDATE Loans SET DueAt=%s, ExtendRequested=0, RemindedOn=NULL WHERE LoanID=%s', (due, loan_id))
                notify(cur, r['UserID'], 'تم تمديد الاستعارة', f"«{r['Title']}» يُرجع قبل {due:%Y-%m-%d}.", 'loan', loan_id)
            elif action == 'noextend' and staff and r['ExtendRequested']:
                cur.execute('UPDATE Loans SET ExtendRequested=0 WHERE LoanID=%s', (loan_id,))
                notify(cur, r['UserID'], 'تم رفض طلب التمديد', f"يبقى موعد إرجاع «{r['Title']}» كما هو.", 'loan', loan_id)
            elif action == 'alert' and staff and r['Status'] == 'Borrowed':
                text = (request.get_json() or {}).get('message') or f"يرجى إرجاع «{r['Title']}» إلى المكتبة."
                notify(cur, r['UserID'], 'تنبيه من إدارة المكتبة', text, 'loan', loan_id)
            else:
                raise Refuse('الإجراء غير مسموح')
            audit(cur, me['id'], 'LOAN_' + action.upper(), 'Loan', loan_id)
            return {'message': 'تم تنفيذ العملية'}
        return run(work)

    @app.route('/api/books/<int:book_id>/shelf', methods=['PUT'])
    @core['require_perm']('books.edit')
    def shelf(book_id):
        data = request.get_json() or {}
        def work(cur):
            cur.execute('UPDATE Books SET Location=%s, Copies=%s WHERE BookID=%s',
                        ((data.get('location') or '')[:150], max(core['to_int'](data.get('copies'), 1), 0), book_id))
            return {'message': 'تم حفظ الموقع'}
        return run(work)

    @app.route('/api/books/<int:book_id>/copies', methods=['POST'])
    @core['require_perm']('books.edit')
    def add_copy(book_id):
        def work(cur):
            n = one(cur, 'SELECT COUNT(*) n FROM BookCopies WHERE BookID=%s', book_id)['n'] + 1
            cur.execute('INSERT INTO BookCopies (BookID, Barcode) VALUES (%s,%s)', (book_id, f'ZU-{book_id}-{n}'))
            recount(cur, book_id)
            return {'message': f'أضيفت نسخة بالباركود ZU-{book_id}-{n}'}
        return run(work)

    @app.route('/api/admin/fine-rate', methods=['PUT'])
    @auth('Admin')
    def fine_rate():
        def work(cur):
            try:
                value = float((request.get_json() or {}).get('value'))
            except (TypeError, ValueError):
                raise Refuse('أدخل قيمة رقمية')
            if not 0 <= value <= 1000:
                raise Refuse('قيمة غير صالحة')
            cur.execute("UPDATE Settings SET SettingValue=%s WHERE SettingKey='fine_per_day'", (f'{value:.2f}',))
            return {'message': 'تم حفظ قيمة الغرامة اليومية'}
        return run(work)

    @app.route('/api/reports/loans.xlsx')
    @auth(*STAFF)
    def loans_report():
        from openpyxl import Workbook
        conn, cur = db()
        try:
            cur.execute(SELECT + 'ORDER BY overdue DESC, l.LoanID DESC')
            wb = Workbook()
            ws = wb.active
            ws.sheet_view.rightToLeft = True
            ws.append(['الكتاب', 'الباركود', 'الطالب', 'البريد', 'الحالة', 'الاستعارة', 'الاسترداد', 'الإرجاع', 'متأخر', 'الغرامة', 'مسددة'])
            for r in cur.fetchall():
                ws.append([r['Title'], r['Barcode'], r['Username'], r['Email'], r['Status'], r['BorrowedAt'], r['DueAt'],
                           r['ReturnedAt'], 'نعم' if r['overdue'] else 'لا', r['fine'], 'نعم' if r['FinePaid'] else 'لا'])
            out = io.BytesIO()
            wb.save(out)
            out.seek(0)
            return send_file(out, as_attachment=True, download_name='loans.xlsx')
        finally:
            cur.close(); conn.close()

    @app.route('/api/books/<int:book_id>/isbn', methods=['PUT'])
    @core['require_perm']('books.edit')
    def save_isbn(book_id):
        code = str((request.get_json() or {}).get('isbn') or '').replace('-', '').replace(' ', '').upper()
        def work(cur):
            valid = False
            if len(code) == 13 and code.isdigit():
                valid = sum(int(c) * (1 if i % 2 == 0 else 3) for i, c in enumerate(code)) % 10 == 0
            elif len(code) == 10 and code[:9].isdigit() and code[9] in '0123456789X':
                valid = sum((10 - i) * (10 if c == 'X' else int(c)) for i, c in enumerate(code)) % 11 == 0
            if not valid:
                raise Refuse('رقم ISBN غير صحيح')
            cur.execute('UPDATE Books SET ISBN=%s WHERE BookID=%s', (code, book_id))
            return {'message': 'تم حفظ رقم ISBN'}
        return run(work)

    @app.route('/api/activity-seats')
    @auth()
    def activity_seats():
        def work(cur):
            cur.execute('SELECT a.ActivityID id, a.Capacity - COUNT(p.ActivityID) seats FROM Activities a '
                        'LEFT JOIN ActivityParticipation p ON p.ActivityID=a.ActivityID GROUP BY a.ActivityID, a.Capacity')
            return {str(r['id']): None if r['seats'] is None else int(r['seats']) for r in cur.fetchall()}
        return run(work)

    @app.route('/api/projects', methods=['GET'])
    @auth()
    def project_list():
        def work(cur):
            cur.execute('SELECT ProjectID id, Title, Department, Students, Supervisor, Year, Location, ImageUrl image_url FROM GraduationProjects ORDER BY ProjectID DESC')
            return cur.fetchall()
        return run(work)

    def save_project(pid):
        data = request.get_json() or {}
        def work(cur):
            title, dept = (data.get('title') or '').strip()[:255], (data.get('department') or '').strip()[:150]
            if not title or not dept:
                raise Refuse('العنوان والقسم مطلوبان')
            values = (title, dept, (data.get('students') or '')[:255], (data.get('supervisor') or '')[:150],
                      str(data.get('year') or '')[:10], (data.get('location') or '')[:150], data.get('image_url') or None)
            if pid:
                cur.execute('UPDATE GraduationProjects SET Title=%s, Department=%s, Students=%s, Supervisor=%s, Year=%s, Location=%s, '
                            'ImageUrl=COALESCE(%s, ImageUrl) WHERE ProjectID=%s', values + (pid,))
            else:
                cur.execute('INSERT INTO GraduationProjects (Title, Department, Students, Supervisor, Year, Location, ImageUrl) '
                            'VALUES (%s,%s,%s,%s,%s,%s,%s)', values)
            return {'message': 'تم حفظ المشروع'}
        return run(work)

    app.add_url_rule('/api/projects', 'add_project', core['require_perm']('projects.add')(lambda: save_project(None)), methods=['POST'])
    app.add_url_rule('/api/projects/<int:pid>', 'edit_project', core['require_perm']('projects.edit')(save_project), methods=['PUT'])

    @app.route('/api/projects/<int:pid>', methods=['DELETE'])
    @core['require_perm']('projects.edit')
    def delete_project(pid):
        def work(cur):
            cur.execute('DELETE FROM GraduationProjects WHERE ProjectID=%s', (pid,))
            return {'message': 'تم حذف المشروع'}
        return run(work)

    @app.route('/api/submissions', methods=['GET'])
    @auth()
    def submission_list():
        me = me_()
        def work(cur):
            if me['role'] in STAFF:
                cur.execute('SELECT s.SubmissionID id, s.*, u.Username FROM Submissions s JOIN Users u ON u.UserID=s.UserID '
                            'ORDER BY s.Status=\'Pending\' DESC, s.Status=\'Approved\' DESC, s.SubmissionID DESC LIMIT 200')
            else:
                cur.execute('SELECT s.SubmissionID id, s.*, \'\' Username FROM Submissions s WHERE s.UserID=%s ORDER BY s.SubmissionID DESC', (me['id'],))
            return core['serialize'](cur.fetchall())
        return run(work)

    @app.route('/api/submissions', methods=['POST'])
    @auth('Student')
    def submission_add():
        me = me_()
        data = request.get_json() or {}
        def work(cur):
            kind = 'project' if data.get('kind') == 'project' else 'book'
            title = (data.get('title') or '').strip()[:255]
            if not title:
                raise Refuse('العنوان مطلوب')
            cur.execute('INSERT INTO Submissions (UserID, Kind, Title, Author, Department, IssueDate, CoverUrl, CreatedAt) '
                        'VALUES (%s,%s,%s,%s,%s,%s,%s,%s)',
                        (me['id'], kind, title, (data.get('author') or '')[:150], (data.get('department') or '')[:150],
                         (data.get('issue_date') or '')[:20], data.get('cover_url') or None, now()))
            notify_staff(cur, 'طلب إضافة جديد', f"{me['name']}: «{title}»")
            return {'message': 'أُرسل طلبك، وسيصلك إشعار بالقبول أو الرفض'}
        return run(work)

    @app.route('/api/submissions/<int:sid>/<action>', methods=['POST'])
    @auth(*STAFF)
    def submission_review(sid, action):
        def work(cur):
            if action not in ('approve', 'reject', 'deliver'):
                raise Refuse('إجراء غير صالح')
            need = 'Approved' if action == 'deliver' else 'Pending'
            r = one(cur, "SELECT * FROM Submissions WHERE SubmissionID=%s AND Status=%s FOR UPDATE", sid, need)
            if not r:
                raise Refuse('الطلب غير موجود أو تمت مراجعته')
            kind_ar = 'المشروع' if r['Kind'] == 'project' else 'الكتاب'
            if action == 'approve':
                cur.execute("UPDATE Submissions SET Status='Approved' WHERE SubmissionID=%s", (sid,))
                notify(cur, r['UserID'], 'تم قبول طلبك', f"تم قبول طلب إضافة «{r['Title']}»، يرجى الحضور إلى المكتبة لتسليم النسخة الورقية.", 'submission', sid)
                return {'message': 'تم قبول الطلب، وبعد استلام النسخة اضغط «تم التسليم»'}
            if action == 'reject':
                cur.execute("UPDATE Submissions SET Status='Rejected' WHERE SubmissionID=%s", (sid,))
                notify(cur, r['UserID'], 'تم رفض طلبك', f"لم تتم الموافقة على طلب إضافة «{r['Title']}».", 'submission', sid)
                return {'message': 'تم رفض الطلب'}
            year = str(r['IssueDate'] or '')[:4]
            dept = (r['Department'] or '').strip() or 'عام'
            if r['Kind'] == 'book':
                cur.execute('INSERT IGNORE INTO Categories (Name) VALUES (%s)', (dept,))
                cat = one(cur, 'SELECT CategoryID FROM Categories WHERE Name=%s', dept)['CategoryID']
                cur.execute('INSERT INTO Books (Title, Author, Department, CategoryID, PublicationYear, image_url, IsApproved, Copies, UploadedBy) '
                            'VALUES (%s,%s,%s,%s,%s,%s,1,1,%s)',
                            (r['Title'], r['Author'] or 'غير معروف', dept, cat, int(year) if year.isdigit() else None, r['CoverUrl'], r['UserID']))
            else:
                cur.execute('INSERT INTO GraduationProjects (Title, Department, Students, Year, ImageUrl) VALUES (%s,%s,%s,%s,%s)',
                            (r['Title'], dept, r['Author'], year, r['CoverUrl']))
            cur.execute("UPDATE Submissions SET Status='Delivered' WHERE SubmissionID=%s", (sid,))
            notify(cur, r['UserID'], 'تمت إضافة طلبك', f"تم استلام النسخة الورقية وإضافة {kind_ar} «{r['Title']}» إلى المكتبة.", 'submission', sid)
            return {'message': f'تم التسليم وإضافة {kind_ar} إلى النظام'}
        return run(work)

    @app.route('/api/library/stats')
    @auth(*STAFF)
    def paper_stats():
        def work(cur):
            paper = "FROM Books WHERE IsApproved=1 AND IsArchived=0"
            ids = 'BookID IN (SELECT BookID ' + paper + ')'
            count = lambda sql: int(one(cur, sql)['n'] or 0)
            out = {'العناوين': count('SELECT COUNT(*) n ' + paper), 'النسخ': count('SELECT SUM(Copies) n ' + paper)}
            for label, status in (('طلبات معلقة', 'Pending'), ('المحجوزة', 'Reserved'), ('المستعارة', 'Borrowed')):
                out[label] = count(f"SELECT COUNT(*) n FROM Loans WHERE Status='{status}' AND {ids}")
            out['المتأخرة'] = count(f"SELECT COUNT(*) n FROM Loans WHERE Status='Borrowed' AND DueAt<UTC_TIMESTAMP() AND {ids}")
            held = count('SELECT SUM(Copies) n ' + paper + ' AND (OnHold=1 OR IsAvailable=0)')
            out['موقوفة إدارياً'] = held
            used = count(f"SELECT COUNT(*) n FROM Loans l JOIN Books b ON b.BookID=l.BookID WHERE l.Status IN ('Reserved','Borrowed') "
                         f"AND b.OnHold=0 AND b.IsAvailable=1 AND l.{ids}")
            out['المتوفرة'] = max(out['النسخ'] - held - used, 0)
            return out
        return run(work)

    def book_details(cur, book_id):
        book = one(cur, 'SELECT b.BookID id, b.Title, b.Author, b.ISBN, b.Location, b.Copies, b.OnHold, c.Name category '
                        'FROM Books b LEFT JOIN Categories c ON c.CategoryID=b.CategoryID WHERE b.BookID=%s', book_id)
        if not book:
            raise Refuse('الكتاب غير موجود')
        cur.execute(SELECT + 'WHERE l.BookID=%s ORDER BY l.LoanID DESC LIMIT 30', (book_id,))
        loans = cur.fetchall()
        cur.execute('SELECT Barcode, State FROM BookCopies WHERE BookID=%s', (book_id,))
        return {'type': 'book', 'book': core['serialize']([book])[0], 'loans': core['serialize'](loans), 'copies': cur.fetchall()}

    @app.route('/api/books/<int:book_id>/details')
    @auth(*STAFF)
    def details(book_id):
        return run(lambda cur: book_details(cur, book_id))

    @app.route('/api/scan')
    @auth(*STAFF)
    def scan():
        code = (request.args.get('code') or '').strip()
        def work(cur):
            book = one(cur, 'SELECT BookID FROM BookCopies WHERE Barcode=%s', code) or \
                one(cur, 'SELECT BookID FROM Books WHERE ISBN=%s', code.replace('-', ''))
            if book:
                return book_details(cur, book['BookID'])
            token = code.replace(core['QR_PREFIX'], '')
            user = one(cur, 'SELECT UserID id, Username, Email FROM Users WHERE QrToken=%s OR Email=%s', token, code)
            if not user:
                raise Refuse('لم يتم التعرف على الرمز')
            cur.execute(SELECT + 'WHERE l.UserID=%s ORDER BY l.LoanID DESC LIMIT 30', (user['id'],))
            loans = cur.fetchall()
            return {'type': 'student', 'user': user, 'loans': core['serialize'](loans)}
        return run(work)

    @app.route('/api/books/<int:book_id>/paper', methods=['DELETE'])
    @core['require_perm']('books.edit')
    def delete_paper(book_id):
        def work(cur):
            if not one(cur, 'SELECT 1 x FROM Loans WHERE BookID=%s LIMIT 1', book_id):
                try:
                    cur.execute("DELETE FROM Books WHERE BookID=%s", (book_id,))
                    return {'message': 'تم حذف الكتاب'}
                except Exception:
                    pass
            cur.execute('UPDATE Books SET IsArchived=1 WHERE BookID=%s', (book_id,))
            return {'message': 'للكتاب سجلات مرتبطة، فتمت أرشفته بدل الحذف'}
        return run(work)

    def save_paper(book_id):
        data = request.get_json() or {}
        def work(cur):
            title, author = (data.get('title') or '').strip()[:255], (data.get('author') or '').strip()[:150]
            category = (data.get('category') or '').strip()[:150] or 'عام'
            if not title or not author:
                raise Refuse('العنوان والمؤلف مطلوبان')
            cur.execute('INSERT IGNORE INTO Categories (Name) VALUES (%s)', (category,))
            cat = one(cur, 'SELECT CategoryID FROM Categories WHERE Name=%s', category)['CategoryID']
            values = (title, author, category, cat, data.get('location') or None, data.get('image_url') or None)
            if not book_id and one(cur, 'SELECT 1 x FROM Books WHERE Title=%s AND Author=%s', title, author):
                raise Refuse('هذا الكتاب موجود مسبقاً')
            if book_id:
                cur.execute("UPDATE Books SET Title=%s, Author=%s, Department=%s, CategoryID=%s, Location=%s, "
                            "image_url=%s WHERE BookID=%s", values + (book_id,))
            else:
                cur.execute('INSERT INTO Books (Title, Author, Department, CategoryID, Location, image_url, IsApproved) '
                            'VALUES (%s,%s,%s,%s,%s,%s,1)', values)
            audit(cur, me_()['id'], 'SAVE_PAPER_BOOK', 'Book', book_id or cur.lastrowid)
            return {'message': 'تم حفظ الكتاب'}
        return run(work)

    app.add_url_rule('/api/books/paper', 'add_paper', core['require_perm']('books.add')(lambda: save_paper(None)), methods=['POST'])
    app.add_url_rule('/api/books/<int:book_id>/paper', 'edit_paper', core['require_perm']('books.edit')(save_paper), methods=['PUT'])

    @app.route('/api/books/<int:book_id>/hold', methods=['PUT'])
    @auth('Admin')
    def hold(book_id):
        def work(cur):
            cur.execute('UPDATE Books SET OnHold = NOT OnHold WHERE BookID=%s', (book_id,))
            return {'message': 'تم تغيير حالة الحجز الإداري'}
        return run(work)