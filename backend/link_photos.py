"""ربط صور الأغلفة بالكتب الورقية حسب اسم الملف.
1) انسخ الصور إلى uploads/photos بجانب app.py.
2) سمِّ كل صورة باسم كتابها، مثل: علوم البيئة.jpeg
3) شغّل: python link_photos.py"""
import hashlib
import os
import re
import shutil

from app import UPLOAD_DIR, _db


def normalize(text):
    text = re.sub('[\u064B-\u065F\u0640]', '', str(text).lower())
    text = text.translate(str.maketrans('أإآىة', 'ااايه'))
    return ' '.join(re.sub(r'[^\w\s]|_', ' ', text).split())


source, target = os.path.join(UPLOAD_DIR, 'photos'), os.path.join(UPLOAD_DIR, 'real')
os.makedirs(source, exist_ok=True)
os.makedirs(target, exist_ok=True)
conn, cur = _db()
cur.execute("SELECT BookID, Title FROM Books ")
books = cur.fetchall()
linked, missing = 0, []
for file in os.listdir(source):
    name, ext = os.path.splitext(file)
    if ext.lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
        continue
    wanted = normalize(name)
    found = [b for b in books if wanted in (normalize(b['Title']), normalize(b['Title'].split(' - ')[0]))]
    if not found:
        missing.append(file)
        continue
    new_name = hashlib.md5(file.encode('utf-8')).hexdigest() + ext.lower()
    shutil.copyfile(os.path.join(source, file), os.path.join(target, new_name))
    for book in found:
        # الكتاب الذي له صورة يظهر حتى لو كان مؤرشفاً
        cur.execute('UPDATE Books SET image_url=%s, IsArchived=0 WHERE BookID=%s', (f'/uploads/real/{new_name}', book['BookID']))
    linked += 1
conn.commit()
print('صور تم ربطها:', linked)
print('لم يُعرف كتابها:', *missing, sep='\n')