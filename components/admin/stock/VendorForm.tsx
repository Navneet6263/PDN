"use client";
import { useState, type FormEvent } from "react";
import { Alert, Drawer, send } from "./kit";
import type { Vendor } from "./types";

const blank = {
  name: "",
  contactPerson: "",
  mobile: "",
  whatsapp: "",
  address: "",
  gstNumber: "",
  remarks: "",
  active: true,
};
type Draft = typeof blank;

export default function VendorForm({
  vendor,
  canDelete,
  onClose,
  onSaved,
}: {
  vendor: Vendor | null;
  canDelete: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(
    vendor ? { ...blank, ...vendor } : blank,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof Draft, value: string | boolean) =>
    setDraft((d) => ({ ...d, [key]: value }));
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const save = (e: FormEvent) => {
    e.preventDefault();
    const body = Object.fromEntries(
      Object.entries(draft).filter(([k]) => k in blank),
    );
    void run(() =>
      send(
        vendor ? `/admin/vendors/${vendor.id}` : "/admin/vendors",
        vendor ? "PUT" : "POST",
        body,
      ),
    );
  };
  const field = (
    key: keyof Draft,
    label: string,
    props: Record<string, unknown> = {},
  ) => (
    <label className="label">
      {label}
      <input
        className="field"
        value={String(draft[key])}
        onChange={(e) => set(key, e.target.value)}
        {...props}
      />
    </label>
  );
  return (
    <Drawer
      eyebrow={vendor ? vendor.code : "New vendor"}
      title={vendor ? `Edit ${vendor.name}` : "Add a vendor"}
      onClose={onClose}
      footer={
        <>
          {vendor && canDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() => send(`/admin/vendors/${vendor.id}`, "DELETE"))
              }
              className="btn-outline mr-auto rounded-lg text-red-700"
            >
              Delete
            </button>
          )}
          <button
            type="submit"
            form="vendor-form"
            disabled={busy}
            className="btn rounded-lg"
          >
            {busy ? "Saving…" : "Save vendor"}
          </button>
        </>
      }
    >
      <form
        id="vendor-form"
        onSubmit={save}
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          {field("name", "Vendor name", {
            required: true,
            minLength: 2,
            maxLength: 120,
          })}
        </div>
        {field("contactPerson", "Contact person", { maxLength: 120 })}
        {field("mobile", "Mobile number", {
          required: true,
          inputMode: "tel",
          pattern: "[0-9+\\- ]{10,20}",
        })}
        {field("whatsapp", "WhatsApp number", {
          inputMode: "tel",
          pattern: "[0-9+\\- ]{10,20}",
        })}
        {field("gstNumber", "GST number", {
          maxLength: 15,
          placeholder: "15 characters",
          className: "field uppercase",
        })}
        <label className="label sm:col-span-2">
          Address
          <textarea
            rows={2}
            maxLength={500}
            className="field"
            value={draft.address}
            onChange={(e) => set("address", e.target.value)}
          />
        </label>
        <label className="label sm:col-span-2">
          Remarks
          <textarea
            rows={2}
            maxLength={1000}
            className="field"
            value={draft.remarks}
            onChange={(e) => set("remarks", e.target.value)}
          />
        </label>
        <label className="flex items-center gap-3 text-sm sm:col-span-2">
          <input
            type="checkbox"
            className="accent-olive"
            checked={draft.active}
            onChange={(e) => set("active", e.target.checked)}
          />
          Active (shown when recording purchases)
        </label>
      </form>
      {error && <Alert>{error}</Alert>}
    </Drawer>
  );
}
