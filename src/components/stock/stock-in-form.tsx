"use client";

import { CheckIcon, ListIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { saveProduct, type ProductActionError } from "@/actions/products";
import { addStock, saveSupplier } from "@/actions/stock";
import { MoneyInput } from "@/components/calculators/number-field";
import { ChipGroup } from "@/components/my-business/chip-group";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import { isIsoDate, type IsoDate } from "@/lib/dates";
import { Money } from "@/lib/money";
import { productFieldsSchema, type Product } from "@/lib/products/product";
import { isQuantityInput, parseQuantity } from "@/lib/products/quantity";
import { dashboardRoutes } from "@/lib/roles";
import { loadProfit, realUnitCostCents } from "@/lib/stock/load-profit";
import type { Supplier } from "@/lib/stock/stock";
import { BILL_NO_MAX, STOCK_NOTE_MAX, stockInSchema, stockInTotalCents } from "@/lib/stock/stock-input";
import type { LastLoad } from "@/lib/stock/stock-repository";
import type { StockSettings } from "@/lib/stock/stock-settings";
import { cn } from "@/lib/utils";
import { LoadProfitPanel } from "./load-profit-panel";
import { draftPackSize, EMPTY_DRAFT, NewProductFields, type NewProductDraft } from "./new-product-fields";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

const FIELD_CLASS = cn(
  "h-12 w-full min-w-0 rounded-xl border border-input bg-card px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

/** Stands in for an id that does not exist yet, so the form can be checked before anything is created. */
const NOT_YET_SAVED = "00000000-0000-4000-8000-000000000000";

interface StockInFormProps {
  /** Products that can be stocked (put-away ones are left out). */
  products: readonly Product[];
  suppliers: readonly Supplier[];
  settings: StockSettings;
  today: IsoDate;
  initialProductId: string | null;
  /** Only the Owner may add a supplier on the spot. */
  canAddSupplier: boolean;
  /** Only the Owner may add a product on the spot. */
  canAddProduct: boolean;
  /** Where to go after saving (a product page for the Owner, the list for Staff). */
  afterSave: "product" | "list";
  /** What each product's newest load was bought for (empty for Staff, who never see costs). */
  lastLoads: readonly LastLoad[];
  /** Company names used before, offered for a new product. */
  companyNames: readonly string[];
  /** The shop is not on Pro: the database would refuse the save. */
  needsPro: boolean;
}

type FieldName = "product" | "quantity" | "cost" | "price" | "looseMoney" | "extra" | "supplier" | "bill" | "paid" | "date" | "expiry" | "due";

const money = (cents: number): string => Money.fromCents(cents).toInputString();

/**
 * What the boxes start with for a product: what the last load was bought for (bill
 * price and transport apart, so transport is never counted twice), and its prices.
 */
function startingValues(product: Product | null, last: LastLoad | undefined) {
  const cost = last?.unitCostCents ?? product?.costCents ?? 0;
  return {
    cost: cost ? money(cost) : "",
    extra: last?.extraCents ? money(last.extraCents) : "",
    price: product?.priceCents ? money(product.priceCents) : "",
    loosePrice: product?.loosePriceCents != null ? money(product.loosePriceCents) : "",
  };
}

/**
 * Stock in (spec D11): a new load becomes a batch with its own cost and price.
 * A new product can be added right here, and the profit on one pack and one loose
 * unit shows while the numbers are typed. "Already on my shelf" records stock you
 * had before, without any money.
 */
export function StockInForm({
  products: initialProducts,
  suppliers: initialSuppliers,
  settings,
  today,
  initialProductId,
  canAddSupplier,
  canAddProduct,
  afterSave,
  lastLoads,
  companyNames,
  needsPro,
}: StockInFormProps) {
  const t = useTranslations("stock.form");
  const tStock = useTranslations("stock");
  const tProducts = useTranslations("products");
  const tUnits = useTranslations("units");
  const errorText = useStockError();
  const router = useRouter();
  const format = useStockFormat();
  const ids = { product: useId(), qty: useId(), supplier: useId(), bill: useId(), expiry: useId(), due: useId(), date: useId(), note: useId() };

  const first = initialProducts.find((product) => product.id === initialProductId) ?? null;
  const start = startingValues(first, lastLoads.find((load) => load.productId === first?.id));

  const [products, setProducts] = useState(initialProducts);
  // A shop with no products yet starts on the new-product boxes.
  const [draft, setDraft] = useState<NewProductDraft | null>(canAddProduct && initialProducts.length === 0 ? EMPTY_DRAFT : null);
  const [productId, setProductId] = useState<string>(first?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [cost, setCost] = useState(start.cost);
  const [price, setPrice] = useState(start.price);
  const [loosePrice, setLoosePrice] = useState(start.loosePrice);
  const [extra, setExtra] = useState(start.extra);
  const [extraPer, setExtraPer] = useState<"unit" | "load">("unit");
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [supplierId, setSupplierId] = useState("");
  const [newSupplier, setNewSupplier] = useState("");
  const [bill, setBill] = useState("");
  const [expiry, setExpiry] = useState("");
  const [paid, setPaid] = useState<string | null>(null);
  const [due, setDue] = useState("");
  const [date, setDate] = useState<string>(today);
  const [opening, setOpening] = useState(false);
  const [note, setNote] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [saving, setSaving] = useState(false);

  const product = draft ? null : (products.find((candidate) => candidate.id === productId) ?? null);
  const unit = draft?.unit ?? product?.unit ?? null;
  const looseUnit = draft ? (draft.loose ? draft.looseUnit : null) : (product?.looseUnit ?? null);
  const packSize = draft ? draftPackSize(draft) : (product?.packSize ?? null);

  const qty = parseQuantity(quantity) ?? 0;
  const unitCostCents = Money.parse(cost)?.cents ?? 0;
  const extraCents = Money.parse(extra)?.cents ?? 0;
  const priceCents = Money.parse(price)?.cents ?? 0;
  const loosePriceCents = looseUnit && loosePrice.trim() !== "" ? (Money.parse(loosePrice)?.cents ?? null) : null;
  const total = stockInTotalCents({ quantity: qty, unitCostCents, extraCents, extraPer });
  // "Paid now" follows the whole bill until the person types something else.
  const paidCents = opening ? total : paid === null ? total : (Money.parse(paid)?.cents ?? 0);
  const owing = Math.max(0, total - paidCents);
  const profit = loadProfit({ quantity: qty, unitCostCents, extraCents, extraPer, priceCents, packSize: looseUnit ? packSize : null, loosePriceCents });

  function fill(next: ReturnType<typeof startingValues>) {
    setCost(next.cost);
    setExtra(next.extra);
    setExtraPer("unit");
    setPrice(next.price);
    setLoosePrice(next.loosePrice);
  }

  function chooseProduct(id: string) {
    setProductId(id);
    const chosen = products.find((candidate) => candidate.id === id) ?? null;
    fill(startingValues(chosen, lastLoads.find((load) => load.productId === id)));
    setErrors((previous) => ({ ...previous, product: undefined }));
  }

  function toggleNewProduct() {
    setErrors({});
    if (draft) {
      setDraft(null);
      chooseProduct(productId);
    } else {
      setDraft(EMPTY_DRAFT);
      fill(startingValues(null, undefined));
    }
  }

  /** Which field a refused value belongs to. */
  function fieldFor(path: PropertyKey | undefined): FieldName {
    switch (path) {
      case "productId": return "product";
      case "quantity": return "quantity";
      case "unitCostCents": return "cost";
      case "priceCents": return "price";
      case "loosePriceCents": return "looseMoney";
      case "extraCents": return "extra";
      case "supplierId": return "supplier";
      case "billNo": return "bill";
      case "paidCents": return "paid";
      case "expiryDate": return "expiry";
      case "dueDate": return "due";
      default: return "date";
    }
  }

  function productErrorText(code: string): string {
    const known = ["nameRequired", "nameTooLong", "companyRequired", "companyTooLong", "packNeedsLooseUnit", "nameTaken", "limitReached", "invalidAmount", "notAllowed", "tooMany"] as const;
    const found = known.find((candidate) => candidate === code);
    return tProducts(found ?? "saveFailed");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsPro) return;
    if (!navigator.onLine) return toast.error(t("offline"));
    setErrors({});

    // Everything is checked first, so a mistake never leaves a half-made product or supplier behind.
    const newProduct = draft
      ? productFieldsSchema.safeParse({
          name: draft.name,
          kind: draft.kind,
          companyName: draft.company,
          unit: draft.unit,
          costCents: realUnitCostCents({ quantity: qty, unitCostCents, extraCents, extraPer }),
          priceCents,
          barcode: "",
          notes: "",
          packSize: draftPackSize(draft),
          looseUnit: draft.loose ? draft.looseUnit : null,
          loosePriceCents,
        })
      : null;
    if (newProduct && !newProduct.success) return setErrors({ product: productErrorText(newProduct.error.issues[0]?.message ?? "") });

    const typedSupplier = !opening && canAddSupplier ? newSupplier.trim() : "";
    const parsed = stockInSchema.safeParse({
      productId: draft ? NOT_YET_SAVED : productId,
      quantity: parseQuantity(quantity),
      unitCostCents: Money.parse(cost)?.cents ?? -1,
      priceCents: Money.parse(price)?.cents ?? -1,
      loosePriceCents: looseUnit && loosePrice.trim() !== "" ? (Money.parse(loosePrice)?.cents ?? -1) : null,
      extraCents: extra.trim() === "" ? 0 : (Money.parse(extra)?.cents ?? -1),
      extraPer,
      supplierId: opening ? null : typedSupplier ? NOT_YET_SAVED : supplierId || null,
      billNo: opening ? null : bill,
      expiryDate: settings.expiry && expiry !== "" ? expiry : null,
      paidCents,
      dueDate: !opening && owing > 0 && due !== "" ? due : null,
      date: isIsoDate(date) ? date : "",
      opening,
      note: note || null,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const code = issue?.message ?? "invalid";
      const field = issue?.path[0] === "productId" && !productId ? "product" : fieldFor(issue?.path[0]);
      const known = ["quantityRequired", "invalidAmount", "invalidDate", "futureDate", "noteTooLong", "billTooLong", "paidTooMuch", "supplierRequired"];
      return setErrors({ [field]: known.includes(code) ? errorText(code as never) : errorText("invalid") });
    }

    setSaving(true);
    const input = { ...parsed.data };

    // A new supplier typed on the spot is saved first, so the bill can name them.
    if (typedSupplier) {
      const created = await saveSupplier(null, { name: typedSupplier }).catch(() => null);
      if (!created?.ok) {
        setSaving(false);
        return setErrors({ supplier: errorText(created && !created.ok ? created.error : "saveFailed") });
      }
      input.supplierId = created.value.supplier.id;
      setSuppliers((previous) => [...previous, created.value.supplier].toSorted((a, b) => a.name.localeCompare(b.name)));
      setSupplierId(created.value.supplier.id);
      setNewSupplier("");
    }

    if (newProduct?.success) {
      const created = await saveProduct(null, newProduct.data).catch(() => null);
      if (!created?.ok || !created.product) {
        setSaving(false);
        const code: ProductActionError = created && !created.ok ? created.error : "saveFailed";
        return setErrors({ product: productErrorText(code) });
      }
      // Kept as the chosen product: pressing Save again never makes it twice.
      const added = created.product;
      input.productId = added.id;
      setProducts((previous) => [...previous, added].toSorted((a, b) => a.name.localeCompare(b.name)));
      setProductId(added.id);
      setDraft(null);
    }

    const result = await addStock(input).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      const code = result && !result.ok ? result.error : "saveFailed";
      return toast.error(errorText(code));
    }
    toast.success(t("saved"));
    track("stock_in", {});
    router.push(afterSave === "product" ? `${dashboardRoutes.stock}/${input.productId}` : dashboardRoutes.stock);
  }

  const unitLabel = unit ? tUnits(unit) : "";
  const fieldError = (name: FieldName) =>
    errors[name] ? (
      <p role="alert" className="text-sm text-destructive">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-5 @3xl:grid @3xl:grid-cols-2 @3xl:items-start @3xl:gap-6 @3xl:space-y-0">
      {/* Said first, so nobody types a whole load that cannot be saved. */}
      {needsPro && (
        <p role="status" className="rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm text-pretty @3xl:col-span-2">
          {tStock("needsPro")}
        </p>
      )}

      {/* What came in. */}
      <div className="min-w-0 space-y-5">
        <Section
          title={t("product")}
          action={
            canAddProduct && products.length > 0 && draft ? (
              <Button type="button" variant="outline" onClick={toggleNewProduct}>
                <ListIcon data-icon="inline-start" aria-hidden="true" />
                {t("pickExisting")}
              </Button>
            ) : canAddProduct && !draft ? (
              <Button type="button" variant="outline" onClick={toggleNewProduct}>
                <PlusIcon data-icon="inline-start" aria-hidden="true" />
                {t("newProduct")}
              </Button>
            ) : undefined
          }
        >
          {draft ? (
            <NewProductFields draft={draft} onChange={setDraft} companyNames={companyNames} openPacks={settings.open_packs} error={errors.product} />
          ) : (
            <div className="space-y-2">
              <select id={ids.product} aria-label={t("product")} value={productId} onChange={(event) => chooseProduct(event.target.value)} className={FIELD_CLASS}>
                <option value="">{t("chooseProduct")}</option>
                {products.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                    {candidate.companyName ? ` · ${candidate.companyName}` : ""}
                  </option>
                ))}
              </select>
              {fieldError("product")}
              {products.length === 0 && <p className="text-sm text-muted-foreground">{t("noProducts")}</p>}
            </div>
          )}
        </Section>

        <Section title={t("bought")}>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" checked={opening} onChange={(event) => setOpening(event.target.checked)} className="mt-1 size-5 accent-[var(--color-primary)]" />
            <span>
              <span className="block font-medium">{t("opening")}</span>
              <span className="block text-sm text-pretty text-muted-foreground">{t("openingHint")}</span>
            </span>
          </label>

          <div className="space-y-2">
            <Label htmlFor={ids.qty} className="text-base font-medium">
              {t("quantity")}
              {unitLabel && <span className="ml-1 font-normal text-muted-foreground">({unitLabel})</span>}
            </Label>
            <input
              id={ids.qty}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={quantity}
              onChange={(event) => isQuantityInput(event.target.value) && setQuantity(event.target.value)}
              aria-invalid={errors.quantity ? true : undefined}
              className={cn(FIELD_CLASS, "money h-14 text-lg font-semibold")}
            />
            {fieldError("quantity")}
          </div>

          <MoneyInput id="stock-cost" label={t("cost")} value={cost} onValueChange={setCost} invalid={Boolean(errors.cost)} hint={errors.cost ?? t("costHint")} />

          <fieldset className="space-y-3 rounded-2xl border p-4">
            <legend className="px-1 text-base font-medium">{t("extraTitle")}</legend>
            <p className="text-sm text-pretty text-muted-foreground">{t("extraHint")}</p>
            <MoneyInput id="stock-extra" label={t("extra")} value={extra} onValueChange={setExtra} invalid={Boolean(errors.extra)} hint={errors.extra} />
            <ChipGroup
              name="stock-extra-per"
              legend={t("extraPerLegend")}
              options={[
                { value: "unit", label: t("extraPerUnit") },
                { value: "load", label: t("extraPerLoad") },
              ]}
              value={extraPer}
              onValueChange={setExtraPer}
            />
          </fieldset>

          {settings.expiry && (
            <div className="space-y-2">
              <Label htmlFor={ids.expiry} className="text-base font-medium">{t("expiry")}</Label>
              <input id={ids.expiry} type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} className={cn(FIELD_CLASS, "money")} />
              {fieldError("expiry")}
            </div>
          )}
        </Section>
      </div>

      {/* What it sells for, what it earns and what was paid. */}
      <div className="min-w-0 space-y-5">
        <Section title={t("sell")}>
          <MoneyInput id="stock-price" label={t("price")} value={price} onValueChange={setPrice} invalid={Boolean(errors.price)} hint={errors.price} />
          {looseUnit && (
            <MoneyInput
              id="stock-loose-price"
              label={t("loosePrice", { unit: tUnits(looseUnit) })}
              value={loosePrice}
              onValueChange={setLoosePrice}
              invalid={Boolean(errors.looseMoney)}
              hint={errors.looseMoney ?? (packSize && unit ? t("loosePriceHint", { size: format.amount(looseUnit, packSize), unit: unitLabel }) : undefined)}
            />
          )}
        </Section>

        {unit && <LoadProfitPanel profit={profit} unit={unit} looseUnit={looseUnit} />}

        <Section title={opening ? t("value") : t("payment")}>
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-2xl bg-primary-soft px-4 py-3 text-primary">
            <span className="text-sm font-medium">{opening ? t("value") : t("total")}</span>
            <span className="money text-2xl font-bold">{format.money(total)}</span>
          </p>

          {!opening && (
            <>
              <MoneyInput
                id="stock-paid"
                label={t("paid")}
                value={paid ?? (total > 0 ? money(total) : "")}
                onValueChange={setPaid}
                invalid={Boolean(errors.paid)}
                hint={errors.paid ?? (owing > 0 ? t("owing", { amount: format.money(owing) }) : undefined)}
              />
              {owing > 0 && (
                <div className="space-y-2">
                  <Label htmlFor={ids.due} className="text-base font-medium">{t("due")}</Label>
                  <input id={ids.due} type="date" value={due} onChange={(event) => setDue(event.target.value)} className={cn(FIELD_CLASS, "money")} />
                  {fieldError("due")}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor={ids.supplier} className="text-base font-medium">{t("supplier")}</Label>
                <select id={ids.supplier} value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className={FIELD_CLASS}>
                  <option value="">{t("noSupplier")}</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                  ))}
                </select>
                {canAddSupplier && (
                  <input
                    type="text"
                    value={newSupplier}
                    maxLength={80}
                    onChange={(event) => setNewSupplier(event.target.value)}
                    placeholder={t("newSupplier")}
                    aria-label={t("newSupplier")}
                    className={FIELD_CLASS}
                  />
                )}
                {fieldError("supplier")}
              </div>
            </>
          )}
        </Section>

        <details
          open={moreOpen || Boolean(errors.bill || errors.date)}
          onToggle={(event) => setMoreOpen(event.currentTarget.open)}
          className="rounded-2xl border bg-card"
        >
          <summary className="flex min-h-12 cursor-pointer items-center px-5 font-medium">{t("more")}</summary>
          <div className="space-y-4 px-5 pb-5">
            {!opening && (
              <div className="space-y-2">
                <Label htmlFor={ids.bill} className="text-base font-medium">{t("bill")}</Label>
                <input id={ids.bill} type="text" value={bill} maxLength={BILL_NO_MAX} onChange={(event) => setBill(event.target.value)} className={FIELD_CLASS} />
                {fieldError("bill")}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor={ids.date} className="text-base font-medium">{t("date")}</Label>
              <input id={ids.date} type="date" value={date} max={today} onChange={(event) => setDate(event.target.value || today)} className={cn(FIELD_CLASS, "money")} />
              {fieldError("date")}
            </div>
            <div className="space-y-2">
              <Label htmlFor={ids.note} className="text-base font-medium">{t("note")}</Label>
              <input id={ids.note} type="text" value={note} maxLength={STOCK_NOTE_MAX} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} />
            </div>
          </div>
        </details>

        <Button type="submit" disabled={saving || needsPro} className="h-auto min-h-14 w-full py-3 text-base leading-tight whitespace-normal">
          <CheckIcon data-icon="inline-start" aria-hidden="true" />
          {qty > 0 && unit ? t("saveCount", { quantity: format.amount(unit, qty) }) : t("save")}
        </Button>
      </div>
    </form>
  );
}

/** One titled box of the form. */
function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
