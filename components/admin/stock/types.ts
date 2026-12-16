// Shapes returned by the inventory, vendor and purchase admin APIs.
export type MoveType =
  "opening" | "purchase" | "sale" | "return" | "damage" | "adjustment";

export type StockRow = {
  id: string;
  sku: string;
  size: string;
  color: string;
  onHand: number;
  reserved: number;
  available: number;
  minStock: number;
  active: boolean;
  averageCost: number | null;
  totals: Partial<Record<MoveType, number>>;
  product: {
    id: string;
    number: number;
    code: string;
    name: string;
    image: string;
    category: string;
    price: number;
    published: boolean;
  };
};

export type Move = {
  id: string;
  type: MoveType;
  quantity: number;
  onHandAfter: number;
  reason: string;
  actor: string;
  purchaseId: string | null;
  orderId: string | null;
  createdAt: string;
  sku: string;
  size: string;
  color: string;
  product: string;
};

export type StockSummary = {
  products: number;
  skus: number;
  units: number;
  reserved: number;
  costValue: number;
  retailValue: number;
  uncosted: number;
  low: number;
  out: number;
  openPurchases: number;
  vendorDue: number;
  recent: Move[];
};

export type Vendor = {
  id: string;
  number: number;
  code: string;
  name: string;
  contactPerson: string;
  mobile: string;
  whatsapp: string;
  address: string;
  gstNumber: string;
  remarks: string;
  active: boolean;
  purchases?: number;
  totalPurchased?: number;
  due?: number;
  lastPurchase?: string | null;
};

export type PurchaseStatus =
  "draft" | "ordered" | "partially_received" | "received" | "cancelled";

export type PurchaseItem = {
  id: string;
  variantId: string;
  sku: string;
  size: string;
  color: string;
  product: { id: string; name: string; image: string };
  quantity: number;
  receivedQty: number;
  unitCost: number;
};

export type Purchase = {
  id: string;
  number: number;
  code: string;
  vendor: { id: string; number: number; name: string; code: string };
  purchaseDate: string;
  invoiceNumber: string;
  invoiceUrl: string;
  status: PurchaseStatus;
  additionalCharges: number;
  total: number;
  payable: number;
  amountPaid: number;
  paymentStatus: "none" | "unpaid" | "partial" | "paid";
  notes: string;
  createdBy: string;
  createdAt: string;
  quantity: number;
  receivedQty: number;
  items: PurchaseItem[];
};

export const moveLabels: Record<MoveType, string> = {
  opening: "Opening stock",
  purchase: "Purchase received",
  sale: "Sold (shipped)",
  return: "Customer return",
  damage: "Damaged",
  adjustment: "Adjustment",
};

export const purchaseLabels: Record<PurchaseStatus, string> = {
  draft: "Draft",
  ordered: "Ordered",
  partially_received: "Partly received",
  received: "Received",
  cancelled: "Cancelled",
};

export const variantLabel = (size: string, color: string) =>
  [size || "One size", color].filter(Boolean).join(" · ");

export const stockState = (r: {
  available: number;
  minStock: number;
  active: boolean;
}) =>
  !r.active
    ? "retired"
    : r.available === 0
      ? "out"
      : r.available <= r.minStock
        ? "low"
        : "ok";
