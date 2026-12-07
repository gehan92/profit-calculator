"use client";

import { CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { addStock, saveSupplier } from "@/actions/stock";
import { MoneyInput } from "@/components/calculators/number-field";
import { ChipGroup } from "@/components/my-business/chip-group";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import { isIsoDate, type IsoDate } from "@/lib/dates";
import { Money } from "@/lib/money";
import type { Product } from "@/lib/products/product";
import { isQuantityInput, parseQuantity } from "@/lib/products/quantity";
import { dashboardRoutes } from "@/lib/roles";
import type { Supplier } from "@/lib/stock/stock";
import { BILL_NO_MAX, STOCK_NOTE_MAX, stockInSchema, stockInTotalCents } from "@/lib/stock/stock-input";
import type { StockSettings } from "@/lib/stock/stock-settings";
import { cn } from "@/lib/utils";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

const FIELD_CLASS = cn(
  "h-12 w-full rounded-xl border border-input bg-card px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

interface StockInFormProps {
  /** Products that can be stocked (put-away ones are left out). */
  products: readonly Product[];
  suppliers: readonly Supplier[];
  settings: StockSettings;
  today: IsoDate;
  initialProductId: string | null;
  /** Only the Owner may add a supplier on the spot. */
  canAddSupplier: boolean;
  /** Where to go after saving (a product page for the Owner, the list for Staff). */
  afterSave: "product" | "list";
}

type FieldName = "product" | "quantity" | "cost" | "price" | "looseMoney" | "extra" | "supplier" | "bill" | "paid" | "date" | "expiry" | "due";

/**
 * Stock in (spec D11): a new load becomes a batch with its own cost and price.
 * The total, what is paid now and what is still owed to the supplier update as
 * the numbers are typed. "Already on my shelf" records stock you had before,
 * without any money.
 */
export function StockInForm({ products, suppliers: initialSuppliers, settings, today, initialProductId, canAddSupplier, afterSave }: StockInFormProps) {
  const t = useTranslations("stock.form");
  const tUnits = useTranslations("units");
  const errorText = useStockError();
  const router = useRouter();
  const format = useStockFormat();
  const ids = { product: useId(), qty: useId(), supplier: useId(), bill: useId(), expiry: useId(), due: useId(), date: useId(), note: useId() };

  const first = products.find((product) => product.id === initialProductId) ?? null;
  const [productId, setProductId] = useState<string>(first?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [cost, setCost] = useState(first ? Money.fromCents(first.costCents).toInputString() : "");
  const [price, setPrice] = useState(first ? Money.fromCents(first.priceCents).toInputString() : "");
  const [loosePrice, setLoosePrice] = useState(first?.loosePriceCents != null ? Money.fromCents(first.loosePriceCents).toInputString() : "");
  const [extra, setExtra] = useState("");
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
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [saving, setSaving] = useState(false);

  const product = products.find((candidate) => candidate.id === productId) ?? null;
  const qty = parseQuantity(quantity) ?? 0;
  const unitCostCents = Money.parse(cost)?.cents ?? 0;
  const extraCents = Money.parse(extra)?.cents ?? 0;
  const total = stockInTotalCents({ quantity: qty, unitCostCents, extraCents, extraPer });
  // "Paid now" follows the whole bill until the person types something else.
  const paidCents = opening ? total : paid === null ? total : (Money.parse(paid)?.cents ?? 0);
  const owing = Math.max(0, total - paidCents);

  function chooseProduct(id: string) {
    setProductId(id);
    const chosen = products.find((candidate) => candidate.id === id);
    if (!chosen) return;
    // The product's last known cost and prices are the starting point of the new load.
    setCost(chosen.costCents ? Money.fromCents(chosen.costCents).toInputString() : "");
    setPrice(chosen.priceCents ? Money.fromCents(chosen.priceCents).toInputString() : "");
    setLoosePrice(chosen.loosePriceCents != null ? Money.fromCents(chosen.loosePriceCents).toInputString() : "");
    setErrors((previous) => ({ ...previous, product: undefined }));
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) return toast.error(t("offline"));
    setErrors({});

    // A new supplier typed on the spot is saved first, so the bill can name them.
    let chosenSupplier = supplierId;
    const typedName = newSupplier.trim();
    if (!opening && canAddSupplier && typedName !== "") {
      setSaving(true);
      const created = await saveSupplier(null, { name: typedName }).catch(() => null);
      if (!created?.ok) {
        setSaving(false);
        return setErrors({ supplier: errorText(created && !created.ok ? created.error : "saveFailed") });
      }
      chosenSupplier = created.value.supplier.id;
      setSuppliers((previous) => [...previous, created.value.supplier].toSorted((a, b) => a.name.localeCompare(b.name)));
      setSupplierId(chosenSupplier);
      setNewSupplier("");
    }

    const parsed = stockInSchema.safeParse({
      productId,
      quantity: parseQuantity(quantity),
      unitCostCents: Money.parse(cost)?.cents ?? -1,
      priceCents: Money.parse(price)?.cents ?? -1,
      loosePriceCents: product?.packSize && loosePrice.trim() !== "" ? (Money.parse(loosePrice)?.cents ?? -1) : null,
      extraCents: extra.trim() === "" ? 0 : (Money.parse(extra)?.cents ?? -1),
      extraPer,
      supplierId: opening || chosenSupplier === "" ? null : chosenSupplier,
      billNo: opening ? null : bill,
      expiryDate: settings.expiry && expiry !== "" ? expiry : null,
      paidCents,
      dueDate: !opening && owing > 0 && due !== "" ? due : null,
      date: isIsoDate(date) ? date : "",
      opening,
      note: note || null,
    });
    if (!parsed.success) {
      setSaving(false);
      const issue = parsed.error.issues[0];
      const code = issue?.message ?? "invalid";
      const field = issue?.path[0] === "productId" && !productId ? "product" : fieldFor(issue?.path[0]);
      const known = ["quantityRequired", "invalidAmount", "invalidDate", "futureDate", "noteTooLong", "billTooLong", "paidTooMuch", "supplierRequired"];
      return setErrors({ [field]: known.includes(code) ? errorText(code as never) : errorText("invalid") });
    }

    setSaving(true);
    const result = await addStock(parsed.data).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      const code = result && !result.ok ? result.error : "saveFailed";
      return toast.error(errorText(code));
    }
    toast.success(t("saved"));
    track("stock_in", {});
    router.push(afterSave === "product" ? `${dashboardRoutes.stock}/${productId}` : dashboardRoutes.stock);
  }

  const unitLabel = product ? tUnits(product.unit) : "";
  const fieldError = (name: FieldName) =>
    errors[name] ? (
      <p role="alert" className="text-sm text-destructive">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-6 @3xl:grid @3xl:grid-cols-2 @3xl:items-start @3xl:gap-8 @3xl:space-y-0">
      {/* What came in. */}
      <div className="min-w-0 space-y-6">
      <div className="space-y-2">
        <Label htmlFor={ids.product} className="text-base font-medium">{t("product")}</Label>
        <select id={ids.product} value={productId} onChange={(event) => chooseProduct(event.target.value)} className={FIELD_CLASS}>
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
          className={cn(FIELD_CLASS, "money")}
        />
        {fieldError("quantity")}
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <MoneyInput id="stock-cost" label={t("cost")} value={cost} onValueChange={setCost} invalid={Boolean(errors.cost)} hint={errors.cost} />
        <MoneyInput id="stock-price" label={t("price")} value={price} onValueChange={setPrice} invalid={Boolean(errors.price)} hint={errors.price} />
      </div>

      {product?.packSize != null && product.looseUnit && (
        <MoneyInput
          id="stock-loose-price"
          label={t("loosePrice", { unit: tUnits(product.looseUnit) })}
          value={loosePrice}
          onValueChange={setLoosePrice}
          invalid={Boolean(errors.looseMoney)}
          hint={errors.looseMoney ?? t("loosePriceHint", { size: format.amount(product.looseUnit, product.packSize), unit: tUnits(product.unit) })}
        />
      )}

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

      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" checked={opening} onChange={(event) => setOpening(event.target.checked)} className="mt-1 size-5 accent-[var(--color-primary)]" />
        <span>
          <span className="block font-medium">{t("opening")}</span>
          <span className="block text-sm text-pretty text-muted-foreground">{t("openingHint")}</span>
        </span>
      </label>

      </div>

      {/* Who it came from and what was paid. */}
      <div className="min-w-0 space-y-6">
      {!opening && (
        <>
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

          <div className="space-y-2">
            <Label htmlFor={ids.bill} className="text-base font-medium">{t("bill")}</Label>
            <input id={ids.bill} type="text" value={bill} maxLength={BILL_NO_MAX} onChange={(event) => setBill(event.target.value)} className={FIELD_CLASS} />
            {fieldError("bill")}
          </div>
        </>
      )}

      {settings.expiry && (
        <div className="space-y-2">
          <Label htmlFor={ids.expiry} className="text-base font-medium">{t("expiry")}</Label>
          <input id={ids.expiry} type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} className={cn(FIELD_CLASS, "money")} />
          {fieldError("expiry")}
        </div>
      )}

      <p className="rounded-2xl bg-primary-soft px-4 py-3 text-primary">
        <span className="block text-sm font-medium">{t("total")}</span>
        <span className="money block text-2xl font-semibold">{format.money(total)}</span>
      </p>

      {!opening && (
        <>
          <MoneyInput
            id="stock-paid"
            label={t("paid")}
            value={paid ?? (total > 0 ? Money.fromCents(total).toInputString() : "")}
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
        </>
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

      <Button type="submit" disabled={saving} className="h-auto min-h-11 w-full py-3 text-base">
        <CheckIcon data-icon="inline-start" aria-hidden="true" />
        {t("save")}
      </Button>
      </div>
    </form>
  );
}
