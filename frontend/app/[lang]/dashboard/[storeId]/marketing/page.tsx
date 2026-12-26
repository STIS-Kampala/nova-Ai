"use client";

import { Copy, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Loading, Note, PageTitle, Select, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { formValues, useAction, useGet, useMe, useStore, useStorePath } from "@/lib/hooks";
import { useLang, useT } from "@/lib/i18n";
import { PLATFORMS } from "@/lib/labels";
import { count, days, egp, pick } from "@/lib/lang";
import type { Ad, Campaign, CampaignResult, Product, Report } from "@/lib/types";

export default function MarketingPage() {
  const t = useT();
  const path = useStorePath();
  const [adding, setAdding] = useState(false);
  const { data: campaigns, error, mutate } = useGet<Campaign[]>(`${path}/campaigns`);
  const { data: report, mutate: refreshReport } = useGet<Report>(`${path}/insights?days=30`);
  return (
    <>
      <PageTitle
        actions={
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            <Plus className="size-4" aria-hidden /> {t("حملة جديدة", "New campaign")}
          </Button>
        }
      >
        {t("الإعلانات", "Ads")}
      </PageTitle>
      <div className="mb-6">
        <Note>
          {t(
            "Nova بتجهّز الإعلان ورابط يقيس الطلبات. النشر والدفع بتعملهم بنفسك على كل منصة.",
            "Nova prepares the ads and a link that counts orders. You publish and pay on each platform yourself.",
          )}
        </Note>
      </div>
      {adding && <NewCampaign onDone={() => { setAdding(false); mutate(); }} />}
      <ErrorNote error={error} />
      {!campaigns && !error && <Loading />}
      {campaigns?.length === 0 && !adding && <Empty title={t("لسه مفيش حملات", "No campaigns yet")} />}
      <div className="space-y-6">
        {campaigns?.map((campaign) => (
          <CampaignCard
            key={campaign.id}
            campaign={campaign}
            result={report?.campaigns.find((row) => row.campaign_id === campaign.id)}
            onChange={() => { mutate(); refreshReport(); }}
          />
        ))}
      </div>
    </>
  );
}

function NewCampaign({ onDone }: { onDone: () => void }) {
  const t = useT();
  const lang = useLang();
  const path = useStorePath();
  const { data: me } = useMe();
  const { data: products } = useGet<Product[]>(`${path}/products`);
  const { busy, error, run } = useAction();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const byAi = (event.nativeEvent as SubmitEvent).submitter?.dataset.by === "ai";
    const { name, goal, product_id, ...rest } = formValues(event.currentTarget);
    const body = { ...rest, product_id: product_id || null, ...(byAi ? { goal } : { name: name || t("حملة", "Campaign") }) };
    const made = await run(byAi ? "ai" : "manual", () => api(`${path}/campaigns${byAi ? "/draft" : ""}`, "POST", body));
    if (made) onDone();
  }

  return (
    <Card className="mb-6">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="empty:hidden sm:col-span-2"><ErrorNote error={error} /></div>
        <Field label={t("اسم الحملة", "Campaign name")}><Input name="name" maxLength={120} /></Field>
        <Field label={t("المنتج", "Product")}>
          <Select name="product_id">
            <option value="">{t("المتجر كله", "The whole store")}</option>
            {products?.filter((p) => p.status === "published").map((p) => <option key={p.id} value={p.id}>{pick(p, "title", lang)}</option>)}
          </Select>
        </Field>
        <Field label={t("الميزانية (جنيه)", "Budget (EGP)")}><Input name="budget" type="number" min={1} step="0.01" required dir="ltr" /></Field>
        <Field label={t("كام يوم؟", "How many days?")}><Input name="days" type="number" min={1} max={90} defaultValue={7} required dir="ltr" /></Field>
        <Field label={t("الهدف (للذكاء الاصطناعي)", "Goal (for the AI)")} className="sm:col-span-2"><Input name="goal" maxLength={500} /></Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          {me?.ai_ready && (
            <Button type="submit" data-by="ai" busy={busy === "ai"} disabled={busy !== ""}>
              <Sparkles className="size-4" aria-hidden /> {t("اكتب الإعلانات لي", "Write the ads for me")}
            </Button>
          )}
          <Button type="submit" data-by="me" look={me?.ai_ready ? "plain" : "main"} busy={busy === "manual"} disabled={busy !== ""}>
            {t("هكتبها بنفسي", "I will write them")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function CampaignCard({ campaign, result, onChange }: { campaign: Campaign; result?: CampaignResult; onChange: () => void }) {
  const t = useT();
  const lang = useLang();
  const side = lang === "ar" ? 0 : 1;
  const path = `${useStorePath()}/campaigns/${campaign.id}`;
  const { data: store } = useStore();
  const { busy, error, run } = useAction();
  const [ads, setAds] = useState(campaign.ads);
  const [copied, setCopied] = useState("");
  const isDraft = campaign.status === "draft";
  const target = campaign.product_id ? `/p/${campaign.product_id}` : "";
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/ar/s/${store?.slug}${target}?c=${campaign.code}`;
  const { age_from, age_to, interests, governorates, advice } = campaign.audience;
  const change = (index: number, values: Partial<Ad>) => setAds(ads.map((ad, i) => (i === index ? { ...ad, ...values } : ad)));

  async function act(name: string, work: () => Promise<unknown>) {
    if ((await run(name, work)) !== undefined) onChange();
  }
  async function copy(name: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(name);
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg">{campaign.name}</h2>
        <Badge tone={isDraft ? "wait" : "good"}>{isDraft ? t("مسودة", "Draft") : t("معتمدة", "Approved")}</Badge>
        <span className="text-soft">{egp(campaign.budget, lang)} · {days(campaign.days, lang)}</span>
      </div>
      <div className="mt-3"><ErrorNote error={error} /></div>
      {(age_from || interests?.length) && (
        <p className="mt-3">
          {t("الجمهور:", "Audience:")} {age_from}–{age_to}
          {interests?.length ? ` · ${interests.join(t("، ", ", "))}` : ""}
          {governorates?.length ? ` · ${governorates.join(t("، ", ", "))}` : ""}
        </p>
      )}
      <ul className="mt-4 grid gap-4 lg:grid-cols-3">
        {ads.map((ad, index) => (
          <li key={index} className="space-y-3 rounded-lg border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <Select aria-label={t("المنصة", "Platform")} value={ad.platform} onChange={(e) => change(index, { platform: e.target.value as Ad["platform"] })}>
                {Object.entries(PLATFORMS).map(([code, label]) => <option key={code} value={code}>{label[side]}</option>)}
              </Select>
              <Button look="quiet" aria-label={t("حذف الإعلان", "Delete ad")} onClick={() => setAds(ads.filter((_, i) => i !== index))}><Trash2 className="size-4" aria-hidden /></Button>
            </div>
            <Field label={t("العنوان", "Headline")}><Input dir="auto" value={ad.headline} maxLength={150} onChange={(e) => change(index, { headline: e.target.value })} /></Field>
            <Field label={t("النص", "Text")}><TextArea dir="auto" rows={5} value={ad.text} maxLength={2000} onChange={(e) => change(index, { text: e.target.value })} /></Field>
            <Field label={t("الصورة أو سيناريو الفيديو", "Photo or video script")}><TextArea dir="auto" rows={4} value={ad.visual} maxLength={2000} onChange={(e) => change(index, { visual: e.target.value })} /></Field>
            <Field label={t("نسبة الميزانية %", "Share of budget %")} hint={egp(Math.round((campaign.budget * ad.budget_percent) / 100), lang)}>
              <Input type="number" min={0} max={100} dir="ltr" value={ad.budget_percent} onChange={(e) => change(index, { budget_percent: Number(e.target.value) })} />
            </Field>
            <Button look="plain" onClick={() => copy(`ad${index}`, `${ad.headline}\n\n${ad.text}\n\n${isDraft ? "" : link}`.trim())}>
              <Copy className="size-4" aria-hidden /> {copied === `ad${index}` ? t("اتنسخ", "Copied") : t("انسخ الإعلان", "Copy ad")}
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button look="plain" disabled={ads.length >= 12} onClick={() => setAds([...ads, { platform: "facebook", headline: "", text: "", visual: "", budget_percent: 0 }])}>
          <Plus className="size-4" aria-hidden /> {t("إعلان", "Add an ad")}
        </Button>
        <Button look="plain" busy={busy === "save"} disabled={busy !== ""} onClick={() => act("save", () => api(path, "PATCH", { ads }))}>{t("حفظ", "Save")}</Button>
        {isDraft && (
          <Button
            busy={busy === "approve"}
            disabled={!ads.length || busy !== ""}
            onClick={() => act("approve", async () => { await api(path, "PATCH", { ads }); return api(`${path}/approve`, "POST"); })}
          >
            {t("اعتمد الحملة", "Approve campaign")}
          </Button>
        )}
      </div>
      {advice?.length ? (
        <ul className="mt-4 list-inside list-disc border-t border-line pt-3">{advice.map((tip) => <li key={tip}>{tip}</li>)}</ul>
      ) : null}
      {!isDraft && (
        <div className="mt-5 grid gap-6 border-t border-line pt-4 lg:grid-cols-2">
          <div>
            <h3 className="font-medium">{t("رابط الحملة", "Campaign link")}</h3>
            <p className="text-sm text-soft">{t("حطه في الإعلان عشان نعرف الطلبات اللي جت منه.", "Use it in the ad so its orders are counted.")}</p>
            <p dir="ltr" className="my-2 text-sm break-all">{link}</p>
            <Button look="plain" onClick={() => copy("link", link)}><Copy className="size-4" aria-hidden /> {copied === "link" ? t("اتنسخ", "Copied") : t("انسخ الرابط", "Copy link")}</Button>
          </div>
          <div>
            {result && (
              <p className="mb-3">
                {t(
                  `صرفت ${egp(result.spend, lang)}، وجالك ${count(result.orders, lang)} طلب بمبيعات ${egp(result.sales, lang)}.`,
                  `You spent ${egp(result.spend, lang)} and got ${count(result.orders, lang)} orders worth ${egp(result.sales, lang)}.`,
                )}{" "}
                {result.cost_per_order !== null && t(`الطلب كلفك ${egp(result.cost_per_order, lang)}.`, `Each order cost ${egp(result.cost_per_order, lang)}.`)}
              </p>
            )}
            <form
              className="grid items-end gap-3 sm:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const values = formValues(form);
                act("spend", () => api(`${path}/spend`, "POST", values)).then(() => form.reset());
              }}
            >
              <Field label={t("صرفت (جنيه)", "Spent (EGP)")}><Input name="amount" type="number" min={0.01} step="0.01" required dir="ltr" /></Field>
              <Field label={t("يوم", "Day")}><Input name="day" type="date" required /></Field>
              <Field label={t("على", "On")}><Select name="platform">{Object.entries(PLATFORMS).map(([code, label]) => <option key={code} value={code}>{label[side]}</option>)}</Select></Field>
              <Button type="submit" look="plain" busy={busy === "spend"}>{t("سجّل المصروف", "Record spend")}</Button>
            </form>
          </div>
        </div>
      )}
    </Card>
  );
}
