"use client";

import { ImageOff, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Loading, PageTitle, Picture, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { formValues, useAction, useGet, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { count, egp, pick } from "@/lib/lang";
import type { Photo, Product } from "@/lib/types";

export default function ProductsPage() {
  const t = useT();
  const lang = useLang();
  const here = usePathname();
  const path = useStorePath();
  const [adding, setAdding] = useState(false);
  const { data: products, error } = useGet<Product[]>(`${path}/products`);
  const shown = products?.filter((product) => product.status !== "archived");

  return (
    <>
      <PageTitle
        actions={
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            <Plus className="size-4" aria-hidden /> {t("منتج جديد", "New product")}
          </Button>
        }
      >
        {t("المنتجات", "Products")}
      </PageTitle>
      {adding && <NewProduct />}
      <ErrorNote error={error} />
      {!products && !error && <Loading />}
      {shown?.length === 0 && !adding && (
        <Empty title={t("لسه مفيش منتجات", "No products yet")}>
          {t("ضيف أول منتج بصورة وتكلفة.", "Add your first product with a photo and its cost.")}
        </Empty>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown?.map((product) => {
          const photo = product.images.find((image) => image.status === "ready");
          const isLow = product.status === "published" && product.stock <= product.low_stock_at;
          return (
            <li key={product.id}>
              <Link
                href={`${here}/${product.id}`}
                className="flex h-full gap-4 rounded-xl border border-line bg-card p-3 hover:border-nova"
              >
                {photo ? (
                  <Picture id={photo.id} alt="" className="size-24 shrink-0 rounded-lg" />
                ) : (
                  <span className="grid size-24 shrink-0 place-items-center rounded-lg bg-page text-soft">
                    <ImageOff className="size-6" aria-hidden />
                  </span>
                )}
                <span className="min-w-0 space-y-1">
                  <span className="line-clamp-2 font-medium">
                    {pick(product, "title", lang) || product.raw_name}
                  </span>
                  <span className="block">
                    {product.price ? egp(product.price, lang) : t("بدون سعر", "No price yet")}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={product.status === "published" ? "good" : "plain"}>
                      {product.status === "published" ? t("معروض", "On sale") : t("مسودة", "Draft")}
                    </Badge>
                    <Badge tone={isLow ? "bad" : "plain"}>
                      {isLow ? t("قرب يخلص:", "Low:") : t("متاح:", "In stock:")} {count(product.stock, lang)}
                    </Badge>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function NewProduct() {
  const t = useT();
  const here = usePathname();
  const router = useRouter();
  const path = useStorePath();
  const { busy, error, run } = useAction();

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    const photo = new FormData(event.currentTarget).get("photo");
    const product = await run("create", () =>
      api<Product>(`${path}/products`, "POST", {
        ...values,
        cost_price: values.cost_price || null,
        stock: values.stock || 0,
      }),
    );
    if (!product) return;
    if (photo instanceof File && photo.size) {
      const form = new FormData();
      form.append("photo", photo);
      // The product exists either way; a rejected photo can be replaced on its page.
      await api<Photo>(`${path}/products/${product.id}/images`, "POST", form).catch(() => null);
    }
    router.push(`${here}/${product.id}`);
  }

  return (
    <Card className="mb-6">
      <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
        <div className="empty:hidden sm:col-span-2"><ErrorNote error={error} /></div>
        <Field label={t("إيه المنتج؟", "What is the product?")} className="sm:col-span-2">
          <Input name="raw_name" required maxLength={200} placeholder={t("ساعة كاسيو سوداء", "Black Casio watch")} />
        </Field>
        <Field
          label={t("اللي تعرفه عنه", "What you know about it")}
          hint={t(
            "المقاس، الخامة، اللون، الضمان. الذكاء الاصطناعي بيكتب من اللي هنا ومن الصورة بس.",
            "Size, material, colour, warranty. AI writes only from this and the photo.",
          )}
          className="sm:col-span-2"
        >
          <TextArea name="notes" maxLength={3000} />
        </Field>
        <Field label={t("تكلفته عليك (جنيه)", "Your cost (EGP)")} hint={t("لا يظهر للعملاء", "Customers never see this")}>
          <Input name="cost_price" type="number" inputMode="decimal" min={0} step="0.01" dir="ltr" />
        </Field>
        <Field label={t("الكمية المتاحة", "Quantity in stock")}>
          <Input name="stock" type="number" inputMode="numeric" min={0} defaultValue={0} dir="ltr" />
        </Field>
        <Field label={t("صورة حقيقية للمنتج", "A real photo of the product")} className="sm:col-span-2">
          <Input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" busy={busy !== ""}>{t("حفظ كمسودة", "Save as draft")}</Button>
        </div>
      </form>
    </Card>
  );
}
