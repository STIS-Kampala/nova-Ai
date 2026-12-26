"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { PhotoStudio } from "@/components/photo-studio";
import { PriceHelper } from "@/components/price-helper";
import { SpecEditor } from "@/components/spec-editor";
import { Badge, Button, Card, ErrorNote, Field, Input, Loading, Note, PageTitle, TextArea } from "@/components/ui";
import { api, MISSING } from "@/lib/api";
import { formValues, useAction, useGet, useMe, useStore, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, pick } from "@/lib/lang";
import type { Product } from "@/lib/types";

type Written = { product: Product; identified_as: string; is_certain: boolean; questions: string[] };

export default function ProductPage() {
  const { productId } = useParams<{ productId: string }>();
  const path = `${useStorePath()}/products/${productId}`;
  const { data: product, error, mutate } = useGet<Product>(path, {
    refreshInterval: (latest) =>
      latest?.images.some((image) => image.status === "working") ? 4000 : 0,
  });
  if (error) return <ErrorNote error={error} />;
  if (!product) return <Loading />;
  return <ProductEditor path={path} product={product} onChange={(next) => mutate(next, { revalidate: !next })} />;
}

function ProductEditor({
  path, product, onChange,
}: { path: string; product: Product; onChange: (next?: Product) => void }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { storeId } = useParams<{ storeId: string }>();
  const { data: me } = useMe();
  const { data: store } = useStore();
  const { busy, error, run } = useAction();
  const [written, setWritten] = useState<Written | null>(null);
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const isLive = product.status === "published";

  async function act(name: string, work: () => Promise<Product>) {
    setSaved(false);
    const next = await run(name, work);
    if (next) onChange(next);
    return next;
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    const next = await act("save", () =>
      api<Product>(path, "PATCH", {
        ...values,
        cost_price: values.cost_price || null,
        // Only a live product must keep its price; leaving it out changes nothing.
        price: values.price || (isLive ? undefined : null),
        stock: values.stock || 0,
        low_stock_at: values.low_stock_at || 0,
        keywords: values.keywords.split(/[,،]/).map((word) => word.trim()).filter(Boolean),
      }),
    );
    if (next) setSaved(true);
  }

  async function write() {
    const result = await run("write", () => api<Written>(`${path}/write`, "POST"));
    if (!result) return;
    onChange(result.product);
    setWritten(result);
    setVersion(version + 1);
  }

  return (
    <>
      <Link
        href={`/${lang}/dashboard/${storeId}/products`}
        className="mb-2 inline-flex min-h-11 items-center gap-1 text-nova hover:underline"
      >
        <ArrowRight className="size-4 ltr:-scale-x-100" aria-hidden /> {t("كل المنتجات", "All products")}
      </Link>
      <PageTitle
        actions={
          <>
            {isLive ? (
              <Button
                look="plain"
                busy={busy === "unpublish"}
                onClick={() => act("unpublish", () => api(`${path}/unpublish`, "POST"))}
              >
                {t("وقّف العرض", "Take off sale")}
              </Button>
            ) : (
              <>
                <Button
                  look="danger"
                  busy={busy === "archive"}
                  onClick={async () => {
                    if (!window.confirm(t("تشيل المنتج من القائمة؟", "Remove this product from your list?"))) return;
                    if (await act("archive", () => api(`${path}/archive`, "POST")))
                      router.push(`/${lang}/dashboard/${storeId}/products`);
                  }}
                >
                  {t("إزالة", "Remove")}
                </Button>
                <Button
                  busy={busy === "publish"}
                  disabled={product.missing.length > 0 || busy !== ""}
                  onClick={() => act("publish", () => api(`${path}/publish`, "POST"))}
                >
                  {t("اعرضه للبيع", "Put on sale")}
                </Button>
              </>
            )}
          </>
        }
      >
        <span className="me-3">{pick(product, "title", lang) || product.raw_name}</span>
        <Badge tone={isLive ? "good" : "plain"}>{isLive ? t("معروض", "On sale") : t("مسودة", "Draft")}</Badge>
      </PageTitle>

      <div className="space-y-6">
        <ErrorNote error={error} />
        {!isLive && product.missing.length > 0 && (
          <Note tone="wait">
            {t("قبل العرض محتاج:", "Before it can go on sale:")}{" "}
            {product.missing.map((key) => MISSING[key]?.[lang === "ar" ? 0 : 1] ?? key).join(t("، ", ", "))}
          </Note>
        )}
        {product.supplier_stock !== null && (
          <Note>
            {t("المتاح عند المورّد دلوقتي:", "The supplier has now:")} {count(product.supplier_stock, lang)}
          </Note>
        )}
        <PhotoStudio path={path} product={product} storeName={store ? pick(store, "name", lang) : ""} onChange={() => onChange()} />

        <form key={version} onSubmit={save} className="space-y-6" onChange={() => setSaved(false)}>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg">{t("صفحة المنتج", "Product page")}</h2>
              {me?.ai_ready && !isLive && (
                <Button look="plain" busy={busy === "write"} disabled={busy !== ""} onClick={write}>
                  <Sparkles className="size-4" aria-hidden />
                  {product.title_ar ? t("اكتبها من جديد", "Write it again") : t("اكتبها لي", "Write it for me")}
                </Button>
              )}
            </div>
            {written && (
              <Note tone={written.is_certain ? "plain" : "wait"}>
                <p>{t("المنتج حسب فهمي:", "I understood this as:")} {written.identified_as}</p>
                {written.questions.length > 0 && (
                  <>
                    <p className="mt-2 font-medium">{t("المشتري هيسأل عن:", "Buyers will ask about:")}</p>
                    <ul className="list-inside list-disc">
                      {written.questions.map((question) => <li key={question}>{question}</li>)}
                    </ul>
                  </>
                )}
              </Note>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t("الاسم بالعربي", "Name in Arabic")}>
                <Input name="title_ar" dir="rtl" defaultValue={product.title_ar} maxLength={200} />
              </Field>
              <Field label={t("الاسم بالإنجليزي", "Name in English")}>
                <Input name="title_en" dir="ltr" defaultValue={product.title_en} maxLength={200} />
              </Field>
              <Field label={t("الوصف بالعربي", "Description in Arabic")}>
                <TextArea name="description_ar" dir="rtl" rows={6} defaultValue={product.description_ar} />
              </Field>
              <Field label={t("الوصف بالإنجليزي", "Description in English")}>
                <TextArea name="description_en" dir="ltr" rows={6} defaultValue={product.description_en} />
              </Field>
              <Field label={t("القسم", "Category")}>
                <Input name="category" list="categories" defaultValue={product.category} maxLength={60} />
                <datalist id="categories">
                  {store?.categories.map((category) => <option key={category.ar} value={category.ar} />)}
                </datalist>
              </Field>
              <Field label={t("كلمات البحث", "Search words")} hint={t("افصل بينها بفاصلة", "Separate with commas")}>
                <Input name="keywords" defaultValue={product.keywords.join(t("، ", ", "))} />
              </Field>
              <Field label={t("ملاحظاتك عن المنتج", "Your notes")} className="md:col-span-2" hint={t("ليك وللمساعد بس", "Only you and the assistant see these")}>
                <TextArea name="notes" defaultValue={product.notes} maxLength={3000} />
              </Field>
            </div>
          </Card>
          <Card>
            <h2 className="mb-4 text-lg">{t("السعر والمخزون", "Price and stock")}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t("التكلفة عليك", "Your cost")}>
                <Input name="cost_price" type="number" min={0} step="0.01" dir="ltr" defaultValue={product.cost_price ?? ""} />
              </Field>
              <Field label={t("سعر البيع", "Selling price")}>
                <Input id="price" name="price" type="number" min={0.01} step="0.01" dir="ltr" defaultValue={product.price ?? ""} />
              </Field>
              <Field label={t("الكمية", "Stock")}>
                <Input name="stock" type="number" min={0} dir="ltr" defaultValue={product.stock} />
              </Field>
              <Field label={t("نبهني لما توصل", "Warn me at")}>
                <Input name="low_stock_at" type="number" min={0} dir="ltr" defaultValue={product.low_stock_at} />
              </Field>
            </div>
            <PriceHelper path={path} product={product} />
          </Card>
          <div className="flex items-center gap-3">
            <Button type="submit" busy={busy === "save"} disabled={busy !== ""}>{t("حفظ", "Save")}</Button>
            <span role="status" className="text-nova">{saved && t("اتحفظ", "Saved")}</span>
          </div>
        </form>
        <SpecEditor
          key={`specs-${version}`}
          specs={product.attributes}
          busy={busy === "specs"}
          onSave={(attributes) => act("specs", () => api(path, "PATCH", { attributes }))}
        />
      </div>
    </>
  );
}
