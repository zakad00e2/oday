# ‫تسليم الباك إند لربط الموافقات الأمنية مع ⁦Kashier⁩‬

‫نموذج الموافقات الأمنية باللغتين يرسل بيانات العميل وحالة تذكرة الطيران وملفاً أو ملفين إلى خدمة الموافقات، ثم يفتح صفحة ⁦Kashier⁩ المستضافة. صفحة العودة تستعلم عن حالة الدفع من خدمتنا، ويعرض داشبورد الأدمن الطلبات وبيانات التواصل والسفر مع تنزيل المرفقات. هذه المسارات هي عقد الفرونت إند المطلوب تنفيذه في الباك إند قبل نشر الواجهة.‬

## ‫١. مسارات الخدمة‬

‫كل المسارات أدناه نسبية إلى ⁦`NEXT_PUBLIC_SECURITY_APPROVAL_API_BASE`⁩ المستخدم حالياً للكتالوج. القيمة الافتراضية تشير إلى خدمة الموافقات الحالية، ويُضبط العنوان العام لخدمة الاختبار وقت بناء الفرونت عند الحاجة.‬

| Method | Path | Access | Success |
| --- | --- | --- | --- |
| POST | `/requests` | Public, rate-limited | `201` or replay `200` · `{ "sessionUrl": "https://payments.kashier.io/sessions/SESSION_ID#kcs_test_EXAMPLE" }` |
| GET | `/payments/:trackingToken` | Public, opaque token required | `200` · `{ "status": "pending" }` |
| GET | `/admin/requests?page=1&limit=20` | Admin bearer token | `200` · `{ "data": [ApprovalRequest], "total": 1 }` |
| GET | `/admin/requests/:id/passport` | Admin bearer token | `200` · raw file bytes |
| GET | `/admin/requests/:id/passport?document=2` | Admin bearer token | `200` · raw bytes of the optional second file |

### ‫إنشاء الطلب ⁦`POST /requests`⁩‬

‫الطلب بصيغة ⁦`multipart/form-data`⁩ مع ترويسة ⁦`Idempotency-Key`⁩. يعيد الفرونت استخدام المفتاح في محاولة الإرسال مجدداً من النموذج نفسه ما دامت القيم والمرفقات كما هي. الحقول النصية الاختيارية الفارغة تُحذف من الطلب.‬

| Field | Required | Format or example |
| --- | --- | --- |
| `full_name` | Yes | `Sample Applicant` |
| `whatsapp` | Yes | `+96200000000` |
| `email` | No | `sample@example.com` |
| `nationality` | Yes | Catalog key, e.g. `IRAQ_DOCUMENT` |
| `service_type` | Yes | `24h` or `72h` |
| `departure_country` | Yes | `Jordan` |
| `departure_airport` | Yes | `AMM` |
| `travel_date` | No | ISO date without time, e.g. `2027-02-14` |
| `airline` | Yes | Catalog key, e.g. `EGYPTAIR`, `QATAR_AIRWAYS`, or `OTHER` |
| `custom_airline_name` | If `airline=OTHER` | Airline name supplied by the customer |
| `flight_ticket_number` | Yes for the new form | Confirmed ticket number as text, or an empty string when the customer has no ticket yet |
| `notes` | No | Customer notes |
| `lang` | Yes | `ar` or `en` |
| `agreed_to_policies` | Yes | Literal string `true` |
| `expected_amount` | Yes | Displayed decimal quote, e.g. `110.75` |
| `expected_currency` | Yes | `USD` |
| `passport` | Yes | One JPEG, PNG, or PDF file, up to 10 MiB |
| `passport_extra` | No | One additional JPEG, PNG, or PDF file, up to 10 MiB |

‫احفظوا رقم التذكرة كنص للمحافظة على الأصفار في بدايته. أعيدوه في جدول الطلبات باسم ⁦`flight_ticket_number`⁩، واستخدموا ⁦`null`⁩ عند اختيار العميل أنه لم يحجز تذكرة بعد. يمكن قبول الطلبات القديمة من دون هذا الحقل وتركه غائباً في استجابتها.‬

1. ‫تحقّقوا من الحقول والخيارات النشطة ومدة الخدمة. احسبوا الإجمالي من سعر الجنسية للمدة المختارة ورسوم شركة الطيران باستخدام حساب عشري. السعر المرسل يعبّر عن الإجمالي الذي رآه العميل. إذا اختلف عن السعر المعتمد، أعيدوا ⁦`409 { "code": "PRICE_CHANGED" }`⁩ قبل إنشاء جلسة أو خصم مبلغ. عندها يعيد الفرونت تحميل الأسعار.‬
2. ‫تحقّقوا من حجم كل مرفق ومحتواه الفعلي واحفظوا المرفقات في تخزين خاص. اقبلوا ملفاً أساسياً وملفاً إضافياً اختيارياً كحد أقصى. اضبطوا حد الطلب الإجمالي ليتّسع لـ ⁦`20 MiB`⁩ وترويسات ⁦`multipart`⁩. اربطوا مراجع الملفات بطلب دائم بحالة ⁦`pending`⁩ وسجّلوا وقت الموافقة على السياسات. اجعلوا الطلب يظهر للأدمن من وقت إنشائه. حدّدوا مدة الاحتفاظ وآلية حذف الملفات حسب سياسة المشروع.‬
3. ‫احجزوا مفتاح المحاولة بصورة ذرّية واحفظوا نتيجته مع الطلب. عند تكرار المفتاح مع البيانات نفسها أعيدوا الجلسة المحفوظة. عند اختلاف البيانات أعيدوا ⁦`409`⁩ برمز مختلف عن ⁦`PRICE_CHANGED`⁩. عالجوا انقطاع طلب إنشاء الجلسة بمراجعة مرجع العملية عند مزوّد الدفع قبل إعادة الإنشاء.‬
4. ‫أعيدوا ⁦`400`⁩ أو ⁦`422`⁩ للحقول غير الصالحة، و⁦`413`⁩ للحجم الزائد، و⁦`415`⁩ لنوع ملف مرفوض، و⁦`429`⁩ عند تجاوز حدود الطلبات. نفّذوا حدود الرفع على مستوى الخادم والوسيط مع فسحة لترويسات ⁦`multipart`⁩.‬

### ‫جلسة ⁦Kashier⁩ وتأكيد الدفع‬

‫ابدؤوا بمعرّف التاجر ⁦`MID`⁩ ومفتاحَي ⁦`Payment API Key`⁩ و⁦`Secret Key`⁩ من وضع الاختبار. أعطوا المفتاح السري صلاحيتَي ⁦`Payment sessions: Read, Write`⁩ وصلاحية ⁦`Transactions: Read`⁩. ضعوا عنوان الخروج العام لسيرفر الباك إند ضمن قائمة ⁦`IP allow-list`⁩. تُشارك المفاتيح عبر قناة آمنة وتُحفظ في أسرار بيئة السيرفر. [صلاحيات المفاتيح وإعدادها](https://developers.kashier.io/docs/get-started/secret-keys#payment-sessions)‬

1. ‫من الخادم، أنشئوا الجلسة عبر ⁦`POST /v3/payment/sessions`⁩ على ⁦`https://test-api.kashier.io`⁩ للاختبار و⁦`https://api.kashier.io`⁩ للإنتاج. استخدموا ⁦`Authorization: <Secret Key>`⁩ بالقيمة الخام، و⁦`api-key: <Payment API Key>`⁩، و⁦`merchantId`⁩ المطابق للبيئة. خزّنوا بيانات الاعتماد في أسرار الباك إند. [مرجع إنشاء الجلسة](https://developers.kashier.io/docs/api-reference/payment-sessions/createPaymentSession)‬
2. ‫مرّروا إجمالي الباك إند كسلسلة عشرية، وعملة ⁦`USD`⁩، ومرجع ⁦`order`⁩ فريداً، ووقت انتهاء في المستقبل، واللغة في ⁦`display`⁩. اضبطوا جلسة دفع لمرة واحدة بتحصيل مباشر، وبطريقة ⁦`GET`⁩ للعودة، ودون حفظ البطاقات. اضبطوا ⁦`failureRedirect: false`⁩ لإبقاء المحاولات المتاحة داخل صفحة الدفع. تأكّدوا أن حساب التاجر يدعم تحصيل المبلغ بالدولار قبل النشر. أبقوا الجواز والبيانات الشخصية خارج طلب ⁦Kashier⁩، واستخدموا مرجع الطلب فقط. [دليل جلسات الدفع](https://developers.kashier.io/docs/accept-payments/payment-sessions)‬
3. ‫ولّدوا رمز متابعة عشوائياً، مثلاً ⁦`base64url`⁩ لـ ⁦`32 bytes`⁩ عشوائية. تقبل الواجهة رمزاً من ⁦`32–128`⁩ حرفاً بصيغة ⁦`[A-Za-z0-9_-]`⁩. اضبطوا ⁦`merchantRedirect`⁩ حسب صيغة الترميز في توثيق ⁦Kashier⁩ على عنوان الفرونت المعتمد وصولاً إلى ⁦`/{lang}/airport-coordination/payment/{trackingToken}`⁩. خزّنوا ⁦`sessionId`⁩ الذي أعادته الجلسة مع الطلب ومرجع العملية، وأعيدوا ⁦`sessionUrl`⁩ كاملاً كما يعيده ⁦Kashier⁩، بما فيه الجزء بعد ⁦`#`⁩. [دليل جلسات الدفع](https://developers.kashier.io/docs/accept-payments/payment-sessions)‬
4. ‫اربطوا نقطة ⁦Webhook⁩ في الباك إند وفق التوثيق وتحقّقوا من ⁦`x-kashier-signature`⁩. تحقّقوا من مرجع التاجر والطلب والجلسة والمبلغ والعملة وحالة التحصيل قبل اعتماد ⁦`paid`⁩. يمكن للخادم أيضاً مطابقة الحالة عبر ⁦`GET /v3/payment/sessions/:sessionId/payment`⁩ باستخدام المفتاح السري. اجعلوا معالجة التكرار وتحديث الحالة آمنين عند وصول الإشعارات متأخرة أو بترتيب مختلف. [توثيق الإشعارات](https://developers.kashier.io/docs/webhooks) [مرجع استعلام الجلسة](https://developers.kashier.io/docs/api-reference/payment-sessions/getPaymentSession)‬

‫البريد الإلكتروني اختياري في نموذج الموافقات. دليل البدء السريع يدرج ⁦`customer.email`⁩ ضمن البيانات المطلوبة، ومرجع إنشاء الجلسة يربط بيانات العميل بحفظ البطاقة. اختبروا إنشاء جلسة دفع لمرة واحدة من طلب بلا بريد مع تعطيل حفظ البطاقة. إذا رفضت كاشير الطلب، شاركوا استجابة التحقق لتحديد ما يحتاجه النموذج. [دليل البدء السريع](https://developers.kashier.io/docs/get-started/quickstart) [مرجع إنشاء الجلسة](https://developers.kashier.io/docs/api-reference/payment-sessions/createPaymentSession)‬

### ‫الدفع بالبطاقة و⁦Apple Pay⁩‬

- ‫البطاقة و⁦Apple Pay⁩ يفتحان جلسة ⁦Kashier⁩ المستضافة بالدولار. الجلسة تستخدم لون العلامة من ⁦`brandColor`⁩. تحقّقوا من ظهور ⁦Apple Pay⁩ مع حساب التاجر وجلسة الدولار على جهاز يدعمها. [توثيق Apple Pay](https://developers.kashier.io/docs/accept-payments/apple-pay#kashier-hosted-checkout-page)‬

### ‫قراءة حالة الدفع ⁦`GET /payments/:trackingToken`⁩‬

‫أعيدوا كائناً يحوي ⁦`status`⁩ فقط. تجاهلوا رموز النجاح القادمة من المتصفح عند تحديد الحالة. أرجعوا ⁦`404`⁩ للرمز غير الصالح أو غير المعروف و⁦`Cache-Control: no-store`⁩ لجميع استجابات الحالة. احجبوا رمز المتابعة من سجلات الطلبات والتحليلات قدر الإمكان.‬

| Status | Meaning |
| --- | --- |
| `pending` | Awaiting payment or verification, including a failed attempt that Kashier still allows the customer to retry |
| `paid` | Payment and capture confirmed by the backend for this request |
| `failed` | Confirmed terminal payment failure |
| `expired` | Session expired with no confirmed payment |

### ‫قراءة الجدول وتنزيل الجواز‬

‫تتطلب نقطة الجدول ونقطة التنزيل ⁦`Authorization: Bearer <admin-token>`⁩ والتحقق من صلاحية الأدمن على الخادم. أعيدوا ⁦`401`⁩ عند غياب جلسة صالحة و⁦`403`⁩ عند غياب الصلاحية. رتّبوا الطلبات من الأحدث للأقدم بثبات، وأعيدوا عدد النتائج الكلي قبل التقسيم. أرسلوا أسماء الجنسية والطيران التي يمكن للموظف قراءتها، مع حفظها في الطلب حتى تبقى مفهومة بعد تعديل الكتالوج. يوضّح المثال التالي شكل استجابة الجدول.‬

```json
{
  "data": [
    {
      "id": "req_123",
      "created_at": "2027-01-20T10:00:00Z",
      "full_name": "Sample Applicant",
      "whatsapp": "+96200000000",
      "email": null,
      "nationality_label": "وثيقة عراق",
      "service_type": "24h",
      "departure_country": "Jordan",
      "departure_airport": "AMM",
      "travel_date": null,
      "airline_label": "الخطوط الجوية القطرية",
      "flight_ticket_number": "0771234567890",
      "notes": null,
      "amount": "110.75",
      "currency": "USD",
      "payment_status": "paid",
      "has_passport": true,
      "has_extra_passport": true
    }
  ],
  "total": 1
}
```

‫نقطة التنزيل تُعيد الملف الأساسي افتراضياً، وتُعيد الملف الإضافي عند تمرير ⁦`document=2`⁩. استخدموا ⁦`has_passport`⁩ و⁦`has_extra_passport`⁩ لتحديد وجود كل ملف في الجدول، وأعيدوا ⁦`404`⁩ عند غياب الملف المطلوب. أعيدوا الملف مع ⁦`Content-Type`⁩ مطابق لإحدى قيم ⁦`image/jpeg`⁩ أو ⁦`image/png`⁩ أو ⁦`application/pdf`⁩، و⁦`Content-Disposition: attachment`⁩. اضبطوا ⁦`Cache-Control: no-store`⁩ للجدول والتنزيل، واحجبوا بيانات العميل والمرفقات عن السجلات.‬

## ‫٢. الاختبار قبل النشر‬

- ‫اسمحوا لنطاقات الفرونت المعتمدة بتهيئة ⁦`CORS`⁩ لطلبات ⁦`GET, POST, OPTIONS`⁩ وترويستي ⁦`Authorization, Idempotency-Key`⁩ و⁦`Content-Type`⁩، مع إبقاء إعدادات كتالوج الأسعار.‬
- ‫اختبروا بملفات اصطناعية ومفاتيح ⁦Kashier Test⁩. جرّبوا طلباً بملف واحد وطلباً بملفين، وأعيدوا إرسال نفس المحاولة بعد انقطاع الاستجابة، وتحقّقوا من بقاء طلب وجلسة واحدة. جرّبوا تغيير السعر وإرسال ملف غير صالح.‬
- ‫أكملوا دفعة اختبار وراجعوا أن صفحة العودة تعرض ⁦`pending`⁩ حتى يؤكدها الخادم. جرّبوا دفعاً فاشلاً، وجلسة منتهية، وإشعاراً مكرراً، وطلباً لم يرجع صاحبه إلى الموقع.‬
- ‫افتحوا جدول الطلبات من حساب أدمن وتحقّقوا من الاسم والتواصل وبيانات التذكرة والمبلغ وحالة الدفع، ثم نزّلوا كل مرفق. تحقّقوا أن مستخدماً دون صلاحية لا يستطيع الوصول إلى الجدول أو المرفقات.‬
- ‫بعد تجهيز المسارات، شاركوا مع مطوّر الفرونت إند عنوان خدمة الاختبار للتحقق من رحلة الدفع كاملة. قبل تفعيل الإنتاج، أكّدوا تفعيل حساب التاجر ووسائل الدفع والعملة، واضبطوا مفاتيح الإنتاج ونقطة إشعارات ⁦Webhook⁩ الخاصة ببيئة الإنتاج. [دليل الانتقال إلى الإنتاج](https://developers.kashier.io/docs/get-started/going-live)‬
