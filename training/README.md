# برنامج تدريب الموظفين — منصة مركز التنمية الشبابية لمدينة أبنوب

دليل الإنتاج والتدريب الرسمي باللغة العربية لتأهيل موظفي وإدارة **منصة مركز التنمية الشبابية لمدينة أبنوب** على تنفيذ أعمالهم اليومية بدقة واحترافية.

- **رابط المنصة المنشورة:** `https://abnoub-center.vercel.app`
- **لغة السرد:** العربية المصرية الواضحة والمهذبة (بدون مصطلحات تقنية معقدة).
- **مواصفات إنتاج الفيديو القياسية:** `1920×1080` (16:9) • `30 FPS` • كابشن عربي `.srt` • هوية الأخضر المؤسسي `#14452F` والذهبي `#B08D3B`.

---

## هيكل مجلد التدريب (`training/`)

| المجلد / الملف | الوصف |
| :--- | :--- |
| [curriculum/00-application-inventory.md](./curriculum/00-application-inventory.md) | الجرد الفعلي الموثّق لجميع وحدات وصفحات وأدوار المنصة وتدفق البيانات بينها |
| [curriculum/01-training-curriculum.md](./curriculum/01-training-curriculum.md) | المنهج التدريبي الكامل (14 درساً في 5 مسارات) وخريطة المشاهدة حسب الدور |
| [scripts/](./scripts/) | سكريبتات السرد التفصيلية لكل فيديو (الهدف، الخطوات، الأخطاء الشائعة، التحقق) |
| [storyboards/](./storyboards/) | لوحات المشاهد (Storyboards) مشهد بمشهد: النقرات، الكتابة، التمييز، والمدد |
| [recording-checklists/](./recording-checklists/) | دليل إعداد **OBS Studio** وقوائم الفحص والخصوصية قبل التسجيل لكل درس |
| [assets/](./assets/) | دليل الهوية البصرية للفيديوهات وقالب الترجمة/الكابشن العربي `.srt` |
| [videos/](./videos/) | مجلد حفظ ملفات الفيديو النهائية (`.mp4`) بعد التسجيل الفعلي (لا توجد ملفات وهمية) |

---

## ترتيب المشاهدة الموصى به (الدفعة الأولى — الأهم يومياً)

1. **الدرس 01 — مقدمة المنصة، تسجيل الدخول، لوحة المتابعة، وتغيير كلمة المرور** *(إلزامي للجميع)*
   - السكريبت: [01-intro-login-dashboard.md](./scripts/01-intro-login-dashboard.md)
   - الستوري بورد: [01-intro-login-dashboard.md](./storyboards/01-intro-login-dashboard.md)
   - قائمة الفحص: [01-checklist.md](./recording-checklists/01-checklist.md)
2. **الدرس 02 — تسجيل عضو جديد، رفع المرفقات، دورة الاعتماد، وطباعة الاستمارة والكارنيه** *(شؤون العضوية + المدير التنفيذي + رئيس المجلس)*
   - السكريبت: [02-members-registration-approval-card.md](./scripts/02-members-registration-approval-card.md)
   - الستوري بورد: [02-members-registration-approval-card.md](./storyboards/02-members-registration-approval-card.md)
   - قائمة الفحص: [02-checklist.md](./recording-checklists/02-checklist.md)
3. **الدرس 03 — الإدارة المالية اليومية: الإيصالات، أذون الصرف، صندوق الاعتمادات، والميزانية** *(الإدخال المالي + أمين الصندوق + المدير التنفيذي + رئيس المجلس)*
   - السكريبت: [03-finance-receipts-vouchers-approvals.md](./scripts/03-finance-receipts-vouchers-approvals.md)
   - الستوري بورد: [03-finance-receipts-vouchers-approvals.md](./storyboards/03-finance-receipts-vouchers-approvals.md)
   - قائمة الفحص: [03-checklist.md](./recording-checklists/03-checklist.md)
4. **الدرس 04 — البحث في الأعضاء، تجديد الاشتراكات، الإيقاف، وإعدادات الفئات**
   - [السكريبت](./scripts/04-members-search-renew-settings.md) • [الستوري بورد](./storyboards/04-members-search-renew-settings.md) • [قائمة الفحص](./recording-checklists/04-checklist.md)
5. **الدرس 05 — قيد المراسلات الواردة والصادرة ورفع الصفحات المصوّرة**
   - [السكريبت](./scripts/05-archive-register-correspondence.md) • [الستوري بورد](./storyboards/05-archive-register-correspondence.md) • [قائمة الفحص](./recording-checklists/05-checklist.md)
6. **الدرس 06 — التأشير والإحالة ومتابعة المراسلات السرية والمتأخرة والجهات**
   - [السكريبت](./scripts/06-archive-referrals-confidential-parties.md) • [الستوري بورد](./storyboards/06-archive-referrals-confidential-parties.md) • [قائمة الفحص](./recording-checklists/06-checklist.md)
7. **الدرس 07 — متابعة ميزانية 2026/2027 (المخطط مقابل الفعلي) وخطط الأنشطة السنوية**
   - [السكريبت](./scripts/07-finance-budget-activities.md) • [الستوري بورد](./storyboards/07-finance-budget-activities.md) • [قائمة الفحص](./recording-checklists/07-checklist.md)
8. **الدرس 08 — الحسابات والخزينة والبنوك واستيراد بيانات Excel**
   - [السكريبت](./scripts/08-finance-accounts-excel-import.md) • [الستوري بورد](./storyboards/08-finance-accounts-excel-import.md) • [قائمة الفحص](./recording-checklists/08-checklist.md)

> راجع [دليل إعداد OBS Studio](./recording-checklists/master-obs-studio-guide.md) و[دليل الهوية البصرية](./assets/visual-identity-kit.md) قبل بدء أول جلسة تسجيل.
