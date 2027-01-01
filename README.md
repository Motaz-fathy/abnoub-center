# منصة مركز التنمية الشبابية لمدينة أبنوب

النظام الداخلي المتكامل لإدارة شؤون **مركز التنمية الشبابية لمدينة أبنوب** (مديرية الشباب والرياضة بأسيوط — إدارة شباب أبنوب).
يعمل النظام بالكامل على الخادم المحلي داخل الشبكة الداخلية (LAN) دون الحاجة لأي اتصال بالإنترنت أثناء التشغيل.

---

## التشغيل السريع عبر Docker (على خادم نظيف)

```bash
cp .env.example .env
# عدّل كلمات المرور و SESSION_SECRET و APP_HOST في ملف .env
docker compose up -d --build
docker compose exec app node scripts/seed.mjs
```

---

## وضع التطوير المحلي

```bash
cp .env.example .env
docker compose up -d db
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

> ملف `docker-compose.override.yml` يكشف منفذ قاعدة البيانات على `127.0.0.1:5432` فقط أثناء التطوير، بينما في بيئة الإنتاج لا ينكشف المنفذ خارج شبكة Docker.

---

## نقل الصور إلى خادم محلي بدون إنترنت (Offline Deployment)

1. **على جهاز متصل بالإنترنت:**
   ```bash
   docker compose build
   docker pull postgres:16-alpine caddy:2-alpine
   docker save -o abnoub-center-images.tar abnoub-center-app postgres:16-alpine caddy:2-alpine
   ```
2. **انقل الملف `abnoub-center-images.tar` ومجلد المشروع إلى الخادم المحلي ثم نفّذ:**
   ```bash
   docker load -i abnoub-center-images.tar
   docker compose -f docker-compose.yml up -d
   docker compose -f docker-compose.yml exec app node scripts/seed.mjs
   ```

---

## اعتماد شهادة HTTPS الداخلية (Caddy Local CA) على أجهزة الموظفين

يستخدم Caddy شهادة داخلية (`tls internal`). لاعتمادها على أجهزة الشبكة المحلية بدون تحذير المتصفح:

1. استخرج شهادة الجذر من حاوية Caddy:
   ```bash
   docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./abnoub-center-ca.crt
   ```
2. على أجهزة **Windows**: انقر مرتين على `abnoub-center-ca.crt` ← **Install Certificate** ← **Local Machine** ← **Trusted Root Certification Authorities**.
3. أضف عنوان الخادم في ملف `hosts` أو في DNS الداخلي للشبكة ليشير `center.abnoub.local` إلى IP الخادم.

---

## النسخ الاحتياطي والاستعادة

- يتم أخذ نسخة احتياطية مشفّرة تلقائياً كل ليلة الساعة 2:00 صباحاً (`pg_dump` + `/data/uploads`) مع الاحتفاظ بـ 14 نسخة يومية و12 نسخة شهرية.
- للاستعادة من نسخة احتياطية:
  ```bash
  docker compose exec backup /bin/sh /usr/local/bin/restore.sh /backups/daily/abnoub-center-YYYYMMDD-HHMMSS.tar.gz.enc
  ```

---

## النشر السحابي على Vercel (Cloud Deployment)

يدعم المشروع التشغيل السحابي على **Vercel** مع قاعدة بيانات **Cloud PostgreSQL** (مثل Neon أو Supabase) وتخزين ملفات سحابي (**S3 / Cloudflare R2 / Supabase Storage S3 / Google Cloud Storage**).

### 1. تهيئة قاعدة البيانات السحابية
```bash
# تعيين رابط الاتصال السحابي (يفضل رابط الاتصال المباشر للتهجير)
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require" npm run db:migrate
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require" SEED_DEMO=false ADMIN_INITIAL_PASSWORD="StrongPasswordHere" npm run db:seed:cloud
```
- عند استخدام مجمع اتصالات **PgBouncer** (مثل منفذ `6543` في Supabase)، اضبط `DB_DISABLE_PREPARE=true`.
- يتم تفعيل `SSL` تلقائياً لنطاقات Neon وSupabase أو عبر `DB_SSL=require`، ويمكن التحكم في حجم المجمع عبر `DB_POOL_MAX=3`.

### 2. إعداد متغيرات البيئة على Vercel
أضف المتغيرات التالية في إعدادات مشروع Vercel (راجع `.env.example` للتفاصيل):
- **قاعدة البيانات والأمان**: `DATABASE_URL`، واختيارياً `DATABASE_ADMIN_URL`، و`SESSION_SECRET` (بطول 32 حرفاً على الأقل)، و`ADMIN_INITIAL_PASSWORD`، و`TZ=Africa/Cairo`، و`SEED_DEMO=false`، و`BACKUP_MODE=managed`.
- **التخزين السحابي للمرفقات** (`STORAGE_PROVIDER=s3` أو `r2` أو `gcs`):
  - **S3 / R2**: `S3_BUCKET`، `S3_REGION`، `S3_ENDPOINT`، `S3_ACCESS_KEY_ID`، `S3_SECRET_ACCESS_KEY` (واختيارياً `S3_FORCE_PATH_STYLE`، `S3_KEY_PREFIX`).
  - **GCS**: `GCS_BUCKET`، `GCS_SERVICE_ACCOUNT_JSON` (واختيارياً `GCS_KEY_PREFIX`).

> **ملاحظة حول حد رفع الملفات على Vercel**: نظراً لحد حجم الطلب في دوال Vercel Serverless (4.5 ميجابايت)، يُطبَّق حد أقصى آمن قدره **4 ميجابايت** لكل ملف مرفوع أو ملف Excel مستورد عند التشغيل على Vercel (`VERCEL=1`)، بينما يظل الحد في التشغيل المحلي عبر Docker هو 20 ميجابايت للمرفقات و10 ميجابايت لملفات Excel.
