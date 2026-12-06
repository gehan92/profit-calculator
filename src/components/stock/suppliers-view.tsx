"use client";

import { PhoneIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { archiveSupplier, payTheSupplier, saveSupplier } from "@/actions/stock";
import { MoneyInput } from "@/components/calculators/number-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";
import type { IsoDate } from "@/lib/dates";
import { Money } from "@/lib/money";
import type { Supplier, SupplierBalance } from "@/lib/stock/stock";
import { STOCK_NOTE_MAX, SUPPLIER_NAME_MAX, SUPPLIER_NOTES_MAX, SUPPLIER_PHONE_MAX } from "@/lib/stock/stock-input";
import { cn } from "@/lib/utils";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

const FIELD_CLASS = cn(
  "h-12 w-full rounded-xl border border-input bg-background px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

type Panel = { kind: "edit"; supplier: Supplier | null } | { kind: "pay"; balance: SupplierBalance } | null;

interface SuppliersViewProps {
  balances: readonly SupplierBalance[];
  suppliers: readonly Supplier[];
  today: IsoDate;
  /** Owner: may add, change, put away and pay. The Viewer only reads. */
  canManage: boolean;
}

/** The people the shop buys from, what each one is owed and when it is due (spec D11 "Supplier book"). */
export function SuppliersView({ balances, suppliers, today, canManage }: SuppliersViewProps) {
  const t = useTranslations("stock.suppliers");
  const format = useStockFormat();
  const [panel, setPanel] = useState<Panel>(null);
  const owedTotal = balances.reduce((sum, balance) => sum + Math.max(0, balance.owedCents), 0);
  const byId = new Map(suppliers.map((supplier) => [supplier.id, supplier]));

  return (
    <div className="space-y-5">
      {canManage && (
        <Button type="button" className="h-12 px-5 text-base" onClick={() => setPanel({ kind: "edit", supplier: null })}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("add")}
        </Button>
      )}

      {owedTotal > 0 && (
        <p className="rounded-2xl bg-primary-soft px-4 py-3 text-primary">
          <span className="block text-sm font-medium">{t("owedTotal")}</span>
          <span className="money block text-2xl font-semibold">{format.money(owedTotal)}</span>
        </p>
      )}

      {balances.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-dashed p-6 text-center">
          <p className="font-semibold">{t("emptyTitle")}</p>
          <p className="text-sm text-pretty text-muted-foreground">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {balances.map((balance) => {
            const overdue = balance.nextDue !== null && balance.owedCents > 0 && balance.nextDue < today;
            return (
              <li key={balance.supplierId} className="space-y-2 rounded-2xl border bg-background p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold break-words">{balance.name}</span>
                  {overdue && <Badge variant="destructive">{t("overdue")}</Badge>}
                </div>
                {balance.phone && (
                  <a href={`tel:${balance.phone}`} className="inline-flex min-h-9 items-center gap-2 text-sm text-primary underline underline-offset-4">
                    <PhoneIcon aria-hidden="true" className="size-4" />
                    {balance.phone}
                  </a>
                )}
                <p className="text-sm text-muted-foreground">{t("boughtPaid", { bought: format.money(balance.boughtCents), paid: format.money(balance.paidCents) })}</p>
                <p className={cn("money text-lg font-semibold", balance.owedCents > 0 && "text-destructive")}>
                  {balance.owedCents > 0 ? t("owes", { amount: format.money(balance.owedCents) }) : t("nothingOwed")}
                </p>
                {balance.nextDue && balance.owedCents > 0 && <p className="text-sm text-muted-foreground">{t("due", { date: format.date(balance.nextDue) })}</p>}
                {canManage && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {balance.owedCents > 0 && (
                      <Button type="button" size="sm" className="min-h-10" onClick={() => setPanel({ kind: "pay", balance })}>
                        {t("pay")}
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="outline" className="min-h-10 bg-background" onClick={() => setPanel({ kind: "edit", supplier: byId.get(balance.supplierId) ?? null })}>
                      {t("edit")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Sheet open={panel !== null} onOpenChange={(open) => !open && setPanel(null)}>
        <SheetContent side="bottom" className="mx-auto max-h-[92dvh] max-w-xl overflow-y-auto rounded-t-2xl" onOpenAutoFocus={(event) => event.preventDefault()}>
          {panel?.kind === "edit" && <SupplierForm key={panel.supplier?.id ?? "new"} supplier={panel.supplier} onDone={() => setPanel(null)} />}
          {panel?.kind === "pay" && <PayForm key={panel.balance.supplierId} balance={panel.balance} today={today} onDone={() => setPanel(null)} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SupplierForm({ supplier, onDone }: { supplier: Supplier | null; onDone: () => void }) {
  const t = useTranslations("stock.suppliers");
  const errorText = useStockError();
  const router = useRouter();
  const ids = { name: useId(), phone: useId(), notes: useId() };
  const [name, setName] = useState(supplier?.name ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) return setError(t("offline"));
    setError(null);
    setSaving(true);
    const result = await saveSupplier(supplier?.id ?? null, { name, phone: phone || null, notes: notes || null }).catch(() => null);
    setSaving(false);
    if (!result?.ok) return setError(errorText(result && !result.ok ? result.error : "saveFailed"));
    toast.success(t("saved"));
    router.refresh();
    onDone();
  }

  async function putAway() {
    if (!supplier) return;
    setConfirming(false);
    setSaving(true);
    const result = await archiveSupplier(supplier.id).catch(() => null);
    setSaving(false);
    if (!result?.ok) return setError(errorText(result && !result.ok ? result.error : "saveFailed"));
    toast.success(t("putAway"));
    router.refresh();
    onDone();
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle className="text-xl font-semibold">{supplier ? t("editTitle") : t("addTitle")}</SheetTitle>
        <SheetDescription className="sr-only">{t("addTitle")}</SheetDescription>
      </SheetHeader>
      <form onSubmit={submit} noValidate className="space-y-5 px-4 pb-6">
        <div className="space-y-2">
          <Label htmlFor={ids.name} className="text-base font-medium">{t("name")}</Label>
          <input id={ids.name} type="text" value={name} maxLength={SUPPLIER_NAME_MAX} onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={ids.phone} className="text-base font-medium">{t("phone")}</Label>
          <input id={ids.phone} type="tel" value={phone} maxLength={SUPPLIER_PHONE_MAX} onChange={(event) => setPhone(event.target.value)} className={FIELD_CLASS} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={ids.notes} className="text-base font-medium">{t("notes")}</Label>
          <input id={ids.notes} type="text" value={notes} maxLength={SUPPLIER_NOTES_MAX} onChange={(event) => setNotes(event.target.value)} className={FIELD_CLASS} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving} className="h-auto min-h-14 w-full py-3 text-base">
          {t("save")}
        </Button>
        {supplier && (
          <Button type="button" variant="outline" disabled={saving} className="h-12 w-full bg-background text-base" onClick={() => setConfirming(true)}>
            {t("putAwayButton")}
          </Button>
        )}
      </form>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("putAwayTitle")}
        description={t("putAwayBody")}
        confirmLabel={t("putAwayButton")}
        cancelLabel={t("cancel")}
        onConfirm={() => void putAway()}
      />
    </>
  );
}

function PayForm({ balance, today, onDone }: { balance: SupplierBalance; today: IsoDate; onDone: () => void }) {
  const t = useTranslations("stock.suppliers");
  const errorText = useStockError();
  const format = useStockFormat();
  const router = useRouter();
  const noteId = useId();
  const dateId = useId();
  const [amount, setAmount] = useState(Money.fromCents(Math.max(0, balance.owedCents)).toInputString());
  const [date, setDate] = useState<string>(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) return setError(t("offline"));
    setError(null);
    setSaving(true);
    const result = await payTheSupplier({ supplierId: balance.supplierId, amountCents: Money.parse(amount)?.cents ?? 0, date, note: note || null }).catch(() => null);
    setSaving(false);
    if (!result?.ok) return setError(errorText(result && !result.ok ? result.error : "saveFailed"));
    toast.success(t("paid"));
    router.refresh();
    onDone();
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle className="text-xl font-semibold">{t("payTitle", { name: balance.name })}</SheetTitle>
        <SheetDescription className="text-pretty">{t("payBody", { amount: format.money(balance.owedCents) })}</SheetDescription>
      </SheetHeader>
      <form onSubmit={submit} noValidate className="space-y-5 px-4 pb-6">
        <MoneyInput id="pay-amount" label={t("payAmount")} value={amount} onValueChange={setAmount} />
        <div className="space-y-2">
          <Label htmlFor={dateId} className="text-base font-medium">{t("payDate")}</Label>
          <input id={dateId} type="date" value={date} max={today} onChange={(event) => setDate(event.target.value || today)} className={cn(FIELD_CLASS, "money")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={noteId} className="text-base font-medium">{t("note")}</Label>
          <input id={noteId} type="text" value={note} maxLength={STOCK_NOTE_MAX} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving} className="h-auto min-h-14 w-full py-3 text-base">
          {t("payButton")}
        </Button>
      </form>
    </>
  );
}
