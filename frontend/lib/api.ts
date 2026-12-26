import type { Lang } from "./lang";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: unknown = null,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "offline", "Could not reach the server");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const error = data?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "server_error",
      error?.message ?? "Unexpected answer from the server",
      error?.details,
    );
  }
  return data as T;
}

const MESSAGES: Record<string, [string, string]> = {
  offline: ["تعذر الاتصال بالخادم. تأكد من الإنترنت وحاول تاني.", "Could not reach the server. Check your connection and try again."],
  server_error: ["حصلت مشكلة عندنا. حاول تاني بعد شوية.", "Something went wrong on our side. Try again shortly."],
  login_required: ["سجّل الدخول الأول.", "Please log in first."],
  wrong_login: ["البريد أو كلمة السر غير صحيحة.", "Wrong email or password."],
  email_taken: ["البريد ده له حساب بالفعل. سجّل الدخول.", "This email already has an account. Log in instead."],
  wrong_signup_code: ["كود التسجيل غير صحيح. اطلبه من صاحب الموقع.", "That sign-up code is not right. Ask the site's owner for it."],
  too_many_attempts: ["محاولات كتير. استنى ربع ساعة وحاول تاني.", "Too many attempts. Wait 15 minutes and try again."],
  not_found: ["مش موجود، أو ليس لديك صلاحية.", "Not found, or you do not have access."],
  ai_not_configured: ["الذكاء الاصطناعي لسه مش متوصل على الخادم. تقدر تكمل يدوي.", "AI is not connected on this server yet. You can continue by hand."],
  ai_key_rejected: ["مزود الذكاء الاصطناعي رفض مفتاح الخادم. لازم مسؤول النظام يغيّره.", "The AI provider rejected this server's key. The administrator needs to replace it."],
  ai_no_balance: ["حساب OpenAI الخاص بالموقع رصيده خلص أو وصل لحد الإنفاق. لازم صاحب الموقع يشحنه.", "This site's OpenAI account is out of credit or at its spending limit. The site's owner needs to top it up."],
  ai_busy: ["خدمة الذكاء الاصطناعي مشغولة. حاول بعد دقيقة.", "The AI service is busy. Try again in a minute."],
  ai_unreachable: ["خدمة الذكاء الاصطناعي لم ترد. حاول تاني.", "The AI service did not respond. Try again."],
  ai_failed: ["الذكاء الاصطناعي لم يكمل الطلب. حاول تاني.", "The AI could not complete this. Try again."],
  ai_refused: ["الذكاء الاصطناعي رفض الطلب ده. غيّر الصورة أو الكلام.", "The AI refused this request. Change the photo or the wording."],
  no_credits: ["رصيد الذكاء الاصطناعي للشهر ده خلص.", "This month's AI credits are used up."],
  interrupted: ["العملية توقفت قبل ما تخلص. حاول تاني.", "This stopped before it finished. Try again."],
  assistant_busy: ["المساعد لسه شغال على طلبك الأخير.", "The assistant is still working on your last request."],
  photo_needed: ["ارفع صورة حقيقية للمنتج الأول.", "Upload a real photo of the product first."],
  image_unreadable: ["استخدم صورة JPEG أو PNG أو WebP.", "Use a JPEG, PNG or WebP photo."],
  image_too_large: ["الصورة لازم تكون أقل من 10 ميجا.", "The photo must be under 10 MB."],
  last_photo: ["المنتج المعروض لازم يكون له صورة واحدة على الأقل.", "A product on sale needs at least one photo."],
  unpublish_first: ["وقّف عرض المنتج الأول قبل إعادة كتابته.", "Take the product off sale before rewriting it."],
  cost_missing: ["اكتب تكلفة المنتج عليك الأول.", "Add what the product costs you first."],
  not_ready: ["لسه ناقص:", "Still needed:"],
  out_of_stock: ["الكمية المطلوبة غير متوفرة. قلل الكمية.", "Not enough stock. Lower the quantity."],
  unavailable: ["منتج في السلة لم يعد معروضًا. احذفه وحاول تاني.", "A product in the cart is no longer for sale. Remove it and try again."],
  too_many_orders: ["الرقم ده عمل طلبات كتير النهارده. تواصل مع المتجر.", "Too many orders from this number today. Contact the store."],
  too_many_messages: ["استنى شوية قبل ما تكتب تاني.", "Please wait a little before writing again."],
  store_closed: ["المتجر مغلق حاليًا.", "This store is not open."],
  courier_missing: ["اكتب اسم شركة الشحن.", "Enter the courier's name."],
  note_missing: ["اكتب للعميل سبب الرفض.", "Tell the customer why."],
  wrong_status: ["الحالة اتغيرت. حدّث الصفحة.", "The status has changed. Refresh the page."],
  order_open: ["العميل ده لسه عنده طلب جاري.", "This customer still has an order in progress."],
  return_too_late: ["فترة الاسترجاع انتهت.", "The return period has ended."],
  return_exists: ["فيه طلب استرجاع مفتوح بالفعل.", "There is already an open return request."],
  below_minimum: ["الكمية أقل من الحد الأدنى للمورد.", "Below the supplier's minimum quantity."],
  payment_unavailable: ["المتجر لا يقبل التحويل.", "This store does not accept transfers."],
};

export const MISSING: Record<string, [string, string]> = {
  title_ar: ["اسم المنتج بالعربي", "Arabic name"],
  description_ar: ["وصف بالعربي", "Arabic description"],
  price: ["السعر", "Price"],
  photo: ["صورة", "Photo"],
  unconfirmed_specs: ["تأكيد المواصفات", "Confirming the specs"],
  phone: ["رقم تليفون المتجر", "Store phone number"],
  published_product: ["منتج واحد معروض على الأقل", "At least one product on sale"],
  ads: ["إعلان واحد على الأقل", "At least one ad"],
};

const FIELDS: Record<string, [string, string]> = {
  email: ["البريد الإلكتروني", "Email"],
  password: ["كلمة السر (8 حروف على الأقل)", "Password (at least 8 characters)"],
  name: ["الاسم", "Name"],
  phone: ["رقم الموبايل، مثل 01012345678", "Mobile number, such as 01012345678"],
  whatsapp: ["رقم الواتساب، مثل 01012345678", "WhatsApp number, such as 01012345678"],
  customer_name: ["الاسم", "Name"],
  address: ["العنوان بالتفصيل", "Full address"],
  city: ["المدينة أو الحي", "City or area"],
  governorate: ["المحافظة", "Governorate"],
  price: ["السعر", "Price"],
  cost_price: ["التكلفة", "Cost"],
  stock: ["الكمية", "Stock"],
  budget: ["الميزانية", "Budget"],
  return_window_days: ["مدة الاسترجاع (14 يوم على الأقل بالقانون)", "Return period (at least 14 days by law)"],
  idea: ["الفكرة (جملة على الأقل)", "Your idea (at least a sentence)"],
};

export function errorText(error: unknown, lang: Lang): string {
  const side = lang === "ar" ? 0 : 1;
  if (!(error instanceof ApiError)) return MESSAGES.server_error[side];
  if (error.code === "invalid_input") {
    const items = Array.isArray(error.details) ? error.details : [];
    const names = items.map((item) => {
      const field = String(item?.field ?? "").split(".")[0];
      return FIELDS[field]?.[side] ?? field;
    });
    const unique = [...new Set(names)].filter(Boolean).join(lang === "ar" ? "، " : ", ");
    return (lang === "ar" ? "راجع البيانات: " : "Please check: ") + unique;
  }
  const text = MESSAGES[error.code]?.[side] ?? error.message;
  if (error.code === "not_ready" && Array.isArray(error.details)) {
    const missing = error.details.map((key) => MISSING[String(key)]?.[side] ?? String(key));
    return `${text} ${missing.join(lang === "ar" ? "، " : ", ")}`;
  }
  return text;
}
