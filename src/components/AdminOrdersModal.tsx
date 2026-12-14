import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import {
  buildCustomerPackingSlip,
  buildOrdersCsv,
  DROP_GROUPS,
  filterCustomerOrderGroups,
  formatPrice,
  FULFILLMENT_STATUSES,
  FULFILLMENT_STATUS_LABELS,
  getCartTotalsByCurrency,
  MAX_COURIER_NAME_LENGTH,
  MAX_TRACKING_CODE_LENGTH,
  resolveFulfillmentStatus,
  validateWhatsAppNumber,
  type CustomerOrderGroup,
  type DropGroupId,
  type FulfillmentFilter,
  type FulfillmentStatus,
} from '../shared/dropEngine';
import type { SelectedCustomer } from '../hooks/useCustomerMessaging';
import { ModalListSkeleton } from './LoadingSkeletons';

interface AdminOrdersModalProps {
  open: boolean;
  orders: CustomerOrderGroup[];
  loading: boolean;
  error: string | null;
  busyKey: string | null;
  onRefresh: () => void;
  onUpdateItemFulfillment: (input: {
    roomId: DropGroupId;
    dropId: string;
    status: FulfillmentStatus;
    courierName?: string;
    trackingCode?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onBulkUpdateCustomerOrder: (input: {
    customerId: string;
    items: readonly { roomId: DropGroupId; dropId: string }[];
    status: FulfillmentStatus;
    courierName?: string;
    trackingCode?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onRelistOrderItem: (input: {
    roomId: DropGroupId;
    dropId: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSelectCustomer: (customer: SelectedCustomer) => void;
  onClose: () => void;
}

const STATUS_BADGE_STYLES: Record<FulfillmentStatus, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  paid: 'border-emerald-200 bg-emerald-50 text-[#15803D]',
  packed: 'border-sky-200 bg-sky-50 text-sky-800',
  shipped: 'border-zinc-300 bg-zinc-900 text-white',
};

export function AdminOrdersModal({
  open,
  orders,
  loading,
  error,
  busyKey,
  onRefresh,
  onUpdateItemFulfillment,
  onBulkUpdateCustomerOrder,
  onRelistOrderItem,
  onSelectCustomer,
  onClose,
}: AdminOrdersModalProps) {
  const [statusFilter, setStatusFilter] = useState<FulfillmentFilter>('all');
  const [roomFilter, setRoomFilter] = useState<'all' | DropGroupId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSlipId, setCopiedSlipId] = useState<string | null>(null);
  const [editingTrackingKey, setEditingTrackingKey] = useState<string | null>(null);
  const [courierDraft, setCourierDraft] = useState('');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [confirmUnholdKey, setConfirmUnholdKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const statusTotals = useMemo(() => {
    const counts: Record<FulfillmentStatus, number> = {
      pending: 0,
      paid: 0,
      packed: 0,
      shipped: 0,
    };
    const allDrops = [];
    for (const group of orders) {
      for (const rec of group.records) {
        if (roomFilter !== 'all' && rec.roomId !== roomFilter) continue;
        counts[resolveFulfillmentStatus(rec.drop)] += 1;
        allDrops.push(rec.drop);
      }
    }
    return {
      counts,
      totalBooks: allDrops.length,
      currencyTotals: getCartTotalsByCurrency(allDrops),
    };
  }, [orders, roomFilter]);

  const filteredOrders = useMemo(
    () =>
      filterCustomerOrderGroups({
        groups: orders,
        statusFilter,
        roomFilter,
        searchQuery,
      }),
    [orders, roomFilter, searchQuery, statusFilter]
  );

  if (!open) return null;

  const handleCopyPackingSlip = async (order: CustomerOrderGroup) => {
    const slip = buildCustomerPackingSlip(order);
    try {
      await navigator.clipboard.writeText(slip);
    } catch {
      // Fallback if clipboard blocked
    }
    setCopiedSlipId(order.customerId);
    window.setTimeout(() => {
      setCopiedSlipId((curr) => (curr === order.customerId ? null : curr));
    }, 2200);
  };

  const handleExportCsv = () => {
    const csv = buildOrdersCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `bookstore-orders-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openTrackingEditor = (
    itemKey: string,
    currentCourier?: string,
    currentTracking?: string
  ) => {
    if (editingTrackingKey === itemKey) {
      setEditingTrackingKey(null);
      return;
    }
    setEditingTrackingKey(itemKey);
    setCourierDraft(currentCourier ?? '');
    setTrackingDraft(currentTracking ?? '');
    setActionError(null);
  };

  const handleSaveTracking = async (
    roomId: DropGroupId,
    dropId: string,
    nextStatus: FulfillmentStatus
  ) => {
    const res = await onUpdateItemFulfillment({
      roomId,
      dropId,
      status: nextStatus,
      courierName: courierDraft,
      trackingCode: trackingDraft,
    });
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setActionError(null);
    setEditingTrackingKey(null);
  };

  const handleStatusChange = async (
    roomId: DropGroupId,
    dropId: string,
    nextStatus: FulfillmentStatus,
    existingCourier?: string,
    existingTracking?: string
  ) => {
    const res = await onUpdateItemFulfillment({
      roomId,
      dropId,
      status: nextStatus,
      courierName: existingCourier,
      trackingCode: existingTracking,
    });
    if (!res.ok) {
      setActionError(res.error);
    } else {
      setActionError(null);
    }
  };

  const handleBulkStatus = async (
    order: CustomerOrderGroup,
    nextStatus: FulfillmentStatus
  ) => {
    const res = await onBulkUpdateCustomerOrder({
      customerId: order.customerId,
      items: order.records.map((r) => ({ roomId: r.roomId, dropId: r.drop.id })),
      status: nextStatus,
    });
    if (!res.ok) {
      setActionError(res.error);
    } else {
      setActionError(null);
    }
  };

  const handleUnhold = async (roomId: DropGroupId, dropId: string) => {
    const res = await onRelistOrderItem({ roomId, dropId });
    setConfirmUnholdKey(null);
    if (!res.ok) {
      setActionError(res.error);
    } else {
      setActionError(null);
    }
  };

  const totalRevenueLabel = statusTotals.currencyTotals
    .map((t) => t.formatted)
    .join(' + ');

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-orders-title"
        data-testid="admin-orders-modal"
        className="animate-aire-sheet flex max-h-[92vh] w-full sm:max-w-3xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-zinc-200/90 bg-white shadow-2xl shadow-zinc-950/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="admin-orders-title"
                className="font-display text-xl font-medium text-zinc-900"
              >
                Orders &amp; Fulfillment
              </h2>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                {loading
                  ? 'Loading claimed orders across 12 PM & 10 PM rooms...'
                  : `${orders.length} ${orders.length === 1 ? 'customer' : 'customers'} · ${statusTotals.totalBooks} ${statusTotals.totalBooks === 1 ? 'book' : 'books'}${totalRevenueLabel ? ` · ${totalRevenueLabel}` : ''}`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                aria-label="Refresh orders"
                title="Refresh orders"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredOrders.length === 0}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close orders board"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Filter tabs + Room selector + Search */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'All', count: statusTotals.totalBooks },
                  { id: 'pending', label: 'Pending', count: statusTotals.counts.pending },
                  { id: 'paid', label: 'Paid', count: statusTotals.counts.paid },
                  { id: 'packed', label: 'Packed', count: statusTotals.counts.packed },
                  { id: 'shipped', label: 'Shipped', count: statusTotals.counts.shipped },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`border-b-2 pb-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-zinc-900 text-zinc-900'
                        : 'border-transparent text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {tab.label}
                    <span className="ml-1 font-mono text-[11px] tabular-nums text-zinc-400">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="admin-orders-room-filter" className="sr-only">
                Filter by drop room
              </label>
              <select
                id="admin-orders-room-filter"
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value as 'all' | DropGroupId)}
                className="h-8 rounded-lg border border-zinc-200/90 bg-[#FAF9F7] px-2 text-xs text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
              >
                <option value="all">All rooms</option>
                {DROP_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.shortLabel}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 sm:w-48">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <label htmlFor="admin-orders-search" className="sr-only">
                  Search orders by customer, book, or ref code
                </label>
                <input
                  id="admin-orders-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buyer, book, ref..."
                  className="h-8 w-full rounded-lg border border-zinc-200/90 bg-[#FAF9F7] pl-8 pr-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Orders body */}
        <div className="flex-1 overflow-y-auto bg-[#F7F6F3] px-4 py-4 sm:px-6 space-y-4">
          {(error || actionError) && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error || actionError}
            </p>
          )}

          {loading ? (
            <ModalListSkeleton rows={4} />
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-zinc-200/80 bg-white px-5 py-12 text-center">
              <Package className="mx-auto h-5 w-5 text-zinc-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-medium text-zinc-800">
                No matching orders
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {orders.length === 0
                  ? 'Claimed books across your 12 PM and 10 PM drops will be grouped by customer here for easy packing.'
                  : 'Try switching status tabs or clearing your search.'}
              </p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const waCheck = validateWhatsAppNumber(order.whatsappNumber, {
                allowEmpty: true,
              });
              const waUrl =
                waCheck.valid && waCheck.digits.length >= 7
                  ? `https://wa.me/${waCheck.digits}?text=${encodeURIComponent(
                      buildCustomerPackingSlip(order)
                    )}`
                  : '';
              const isBulkBusy = busyKey === `bulk:${order.customerId}`;
              const totalLabel = order.totalsByCurrency
                .map((t) => t.formatted)
                .join(' + ');

              const hasPending = order.countsByStatus.pending > 0;
              const hasPaidNotPacked = order.countsByStatus.paid > 0;
              const hasUnshipped =
                order.countsByStatus.pending +
                  order.countsByStatus.paid +
                  order.countsByStatus.packed >
                0;

              return (
                <section
                  key={order.customerId}
                  aria-label={`Order for ${order.customerName}`}
                  className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_4px_rgba(24,24,27,0.04)]"
                >
                  {/* Customer Header */}
                  <div className="border-b border-zinc-100 px-4 py-3.5 sm:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectCustomer({
                                userId: order.customerId,
                                displayName: order.customerName,
                                initialTab: 'history',
                              });
                            }}
                            className="font-display text-base font-medium text-zinc-900 underline decoration-zinc-300 decoration-dotted underline-offset-4 hover:decoration-zinc-900"
                          >
                            {order.customerName}
                          </button>
                          <span className="text-xs text-zinc-500 tabular-nums">
                            {order.records.length}{' '}
                            {order.records.length === 1 ? 'book' : 'books'}
                          </span>
                          {totalLabel && (
                            <>
                              <span aria-hidden="true" className="text-zinc-300">
                                ·
                              </span>
                              <span className="font-mono text-xs font-semibold tabular-nums text-zinc-900">
                                {totalLabel}
                              </span>
                            </>
                          )}
                        </div>

                        {(order.whatsappNumber || order.shippingAddress) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-zinc-500">
                            {order.whatsappNumber && (
                              <span className="inline-flex items-center gap-1 font-mono text-zinc-700">
                                <Phone className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                                {order.whatsappNumber}
                              </span>
                            )}
                            {order.shippingAddress && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                                <span>{order.shippingAddress}</span>
                              </span>
                            )}
                          </div>
                        )}
                        {order.deliveryNote && (
                          <p className="mt-1 text-[11px] text-zinc-500">
                            Note: {order.deliveryNote}
                          </p>
                        )}
                      </div>

                      {/* Quick contact & packing slip actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyPackingSlip(order)}
                          className="inline-flex min-h-7 items-center gap-1 rounded-md border border-zinc-200/90 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950"
                        >
                          {copiedSlipId === order.customerId ? (
                            <>
                              <Check className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                              <span className="text-[#15803D]">Copied slip</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Packing Slip</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectCustomer({
                              userId: order.customerId,
                              displayName: order.customerName,
                              initialTab: 'messages',
                            });
                          }}
                          className="inline-flex min-h-7 items-center gap-1 rounded-md border border-zinc-200/90 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950"
                        >
                          <Mail className="h-3 w-3" aria-hidden="true" />
                          <span>Message</span>
                        </button>

                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-7 items-center gap-1 rounded-md bg-[#15803D] px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-emerald-800"
                          >
                            <MessageCircle className="h-3 w-3" aria-hidden="true" />
                            <span>WhatsApp</span>
                            <ExternalLink className="h-2.5 w-2.5 opacity-80" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Bulk stage advancement row for multi-book orders */}
                    {order.records.length > 1 && hasUnshipped && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5 text-[11px]">
                        <span className="text-zinc-400">Update all books:</span>
                        {hasPending && (
                          <button
                            type="button"
                            disabled={isBulkBusy}
                            onClick={() => void handleBulkStatus(order, 'paid')}
                            className="rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 font-medium text-[#15803D] transition-colors hover:bg-emerald-100 disabled:opacity-50"
                          >
                            Mark All Paid
                          </button>
                        )}
                        {(hasPending || hasPaidNotPacked) && (
                          <button
                            type="button"
                            disabled={isBulkBusy}
                            onClick={() => void handleBulkStatus(order, 'packed')}
                            className="rounded-md border border-sky-200 bg-sky-50/70 px-2 py-0.5 font-medium text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-50"
                          >
                            Mark All Packed
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBulkBusy}
                          onClick={() => void handleBulkStatus(order, 'shipped')}
                          className="rounded-md border border-zinc-300 bg-zinc-900 px-2 py-0.5 font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
                        >
                          Mark All Shipped
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Book Line Items */}
                  <div className="divide-y divide-zinc-100">
                    {order.records.map((rec) => {
                      const itemKey = `${rec.roomId}:${rec.drop.id}`;
                      const status = resolveFulfillmentStatus(rec.drop);
                      const isItemBusy = busyKey === itemKey || isBulkBusy;
                      const isEditingTracking = editingTrackingKey === itemKey;
                      const isConfirmingUnhold = confirmUnholdKey === itemKey;

                      return (
                        <div key={itemKey} className="px-4 py-3 sm:px-5">
                          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="truncate text-sm font-medium text-zinc-900">
                                  {rec.drop.title}
                                </span>
                                <span className="font-mono text-xs tabular-nums text-zinc-700">
                                  {formatPrice(rec.drop.price, rec.drop.currency)}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500">
                                <span>{rec.roomName}</span>
                                {rec.drop.claimCode && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono text-zinc-700">
                                      Ref {rec.drop.claimCode}
                                    </span>
                                  </>
                                )}
                                {(rec.drop.courierName || rec.drop.trackingCode) && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-mono text-zinc-700">
                                      <Truck className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                                      {[rec.drop.courierName, rec.drop.trackingCode]
                                        .filter(Boolean)
                                        .join(' ')}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Stage selector + Tracking + Unhold */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <label htmlFor={`status-${itemKey}`} className="sr-only">
                                Fulfillment status for {rec.drop.title}
                              </label>
                              <select
                                id={`status-${itemKey}`}
                                value={status}
                                disabled={isItemBusy}
                                onChange={(e) =>
                                  void handleStatusChange(
                                    rec.roomId,
                                    rec.drop.id,
                                    e.target.value as FulfillmentStatus,
                                    rec.drop.courierName,
                                    rec.drop.trackingCode
                                  )
                                }
                                className={`h-7 rounded-md border px-2 text-[11px] font-medium focus:outline-none disabled:opacity-50 ${STATUS_BADGE_STYLES[status]}`}
                              >
                                {FULFILLMENT_STATUSES.map((st) => (
                                  <option
                                    key={st}
                                    value={st}
                                    className="bg-white text-zinc-900"
                                  >
                                    {FULFILLMENT_STATUS_LABELS[st]}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                disabled={isItemBusy}
                                onClick={() =>
                                  openTrackingEditor(
                                    itemKey,
                                    rec.drop.courierName,
                                    rec.drop.trackingCode
                                  )
                                }
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/90 bg-white px-2 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-50"
                              >
                                <Truck className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  {rec.drop.trackingCode ? 'Edit tracking' : 'Tracking'}
                                </span>
                              </button>

                              {isConfirmingUnhold ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px]">
                                  <button
                                    type="button"
                                    disabled={isItemBusy}
                                    onClick={() => void handleUnhold(rec.roomId, rec.drop.id)}
                                    className="font-medium text-red-700 hover:underline"
                                  >
                                    Confirm unhold
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmUnholdKey(null)}
                                    className="text-zinc-400 hover:text-zinc-700"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isItemBusy}
                                  onClick={() => setConfirmUnholdKey(itemKey)}
                                  className="px-1.5 text-[11px] text-zinc-400 transition-colors hover:text-red-700 disabled:opacity-50"
                                >
                                  Unhold
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Inline courier & tracking editor */}
                          {isEditingTracking && (
                            <div className="mt-2.5 flex flex-col gap-2 rounded-lg border border-zinc-200/90 bg-[#FAF9F7] p-2.5 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                value={courierDraft}
                                maxLength={MAX_COURIER_NAME_LENGTH}
                                onChange={(e) => setCourierDraft(e.target.value)}
                                placeholder="Courier (e.g. DTDC, India Post)"
                                aria-label="Courier name"
                                className="h-8 rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none sm:w-44"
                              />
                              <input
                                type="text"
                                value={trackingDraft}
                                maxLength={MAX_TRACKING_CODE_LENGTH}
                                onChange={(e) => setTrackingDraft(e.target.value)}
                                placeholder="Tracking number or AWB"
                                aria-label="Tracking number"
                                className="h-8 flex-1 rounded-md border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-900 placeholder:font-sans placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                              />
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isItemBusy}
                                  onClick={() =>
                                    void handleSaveTracking(
                                      rec.roomId,
                                      rec.drop.id,
                                      'shipped'
                                    )
                                  }
                                  className="h-8 rounded-md bg-zinc-900 px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
                                >
                                  Save &amp; Ship
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTrackingKey(null)}
                                  className="h-8 rounded-md px-2 text-[11px] text-zinc-500 hover:text-zinc-900"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
