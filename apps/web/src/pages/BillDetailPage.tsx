import { useMutation, useQuery } from "@apollo/client";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Camera,
  Check,
  CheckCircle,
  CreditCard,
  Edit3,
  Receipt,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useMemo, useRef, useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import QuickAddItem from "../components/bill/QuickAddItem";
import ItemsList from "../components/bill/ItemsList";
import AdjustmentsForm from "../components/bill/AdjustmentsForm";
import ReceiptUploadPanel from "../components/bill/ReceiptUploadPanel";
import ReceiptItemsPanel from "../components/bill/ReceiptItemsPanel";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import {
  BILL_QUERY,
  JOIN_BILL,
  REMOVE_PARTICIPANT,
  COMPUTE_SETTLEMENT,
  SET_PAYER,
  UPDATE_BILL,
  DELETE_BILL,
  PUBLISH_BILL,
} from "../graphql/bill";
import { formatCurrency } from "../lib/currency";
import { Bill } from "../types/bill";

export default function BillDetailPage() {
  const { billId } = useParams<{ billId: string }>();
  const id = billId ?? "";
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [showAddPerson, setShowAddPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState("");
  const [receiptJustUploaded, setReceiptJustUploaded] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const { ask, dialogProps } = useConfirm();

  const { data, loading, error, refetch } = useQuery<{ bill: Bill }>(BILL_QUERY, {
    variables: { id },
    skip: !id,
    fetchPolicy: "cache-and-network",
  });

  const bill = data?.bill;
  useDocumentTitle(bill?.title ? bill.title : "Bill");

  // Mutations
  const [joinBill, { loading: joining }] = useMutation(JOIN_BILL, {
    onCompleted: () => {
      setNewPersonName("");
      setShowAddPerson(false);
      addToast("success", "Person added!");
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [removeParticipant] = useMutation(REMOVE_PARTICIPANT, {
    onCompleted: () => {
      addToast("info", "Person removed");
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [setPayer] = useMutation(SET_PAYER, {
    onCompleted: () => {
      addToast("success", "Payer updated!");
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [computeSettlement, { loading: computing }] = useMutation(COMPUTE_SETTLEMENT, {
    onCompleted: () => {
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [publishBill, { loading: publishing }] = useMutation(PUBLISH_BILL, {
    onCompleted: () => {
      navigate(`/bill/${id}/summary`);
    },
    onError: (err) => addToast("error", err.message),
  });

  const [updateBill] = useMutation(UPDATE_BILL, {
    onCompleted: () => {
      addToast("success", "Bill updated!");
      setIsEditingTitle(false);
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [deleteBill] = useMutation(DELETE_BILL, {
    onCompleted: () => {
      addToast("success", "Bill deleted");
      navigate("/dashboard");
    },
    onError: (err) => addToast("error", err.message),
  });

  const isFinalized = bill?.status === "FINALIZED";
  const isDraft = bill?.status === "DRAFT";

  // Handlers
  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPersonName.trim()) return;
    joinBill({ variables: { input: { billId: id, displayName: newPersonName.trim() } } });
  };

  const handleRemovePerson = (participantId: string, name: string) => {
    ask({
      title: `Remove ${name}?`,
      description: "This person will be removed from the bill.",
      confirmLabel: "Remove",
      variant: "danger",
      onConfirm: () => removeParticipant({ variables: { billId: id, participantId } }),
    });
  };

  const handleSetPayer = (participantId: string) => {
    setPayer({ variables: { billId: id, participantId } });
  };

  // Auto-compute settlement
  // Build a fingerprint of the data that affects settlement.
  // When the fingerprint changes (and bill is already loaded), silently recompute.
  const billLoaded = useRef(false);
  const lastFingerprintRef = useRef<string | null>(null);

  const computeFingerprint = useMemo(() => {
    // Only auto-recompute settlement for published (OPEN) bills
    if (!bill || bill.status !== "OPEN") return null;
    if (!bill.payerParticipantId || bill.items.length === 0) return null;
    const items = bill.items
      .map((i) => `${i.id}:${i.unitPriceCents}:${i.quantity}:${i.shares.map((s) => `${s.participantId}:${s.shareWeight}`).sort().join(",")}`)
      .sort()
      .join("|");
    const adjs = bill.adjustments
      .map((a) => `${a.type}:${a.amountCents}:${a.allocation}`)
      .sort()
      .join("|");
    return `${bill.payerParticipantId}|${bill.participants.map((p) => p.id).sort().join(",")}|${items}|${adjs}`;
  }, [bill]);

  useEffect(() => {
    if (!bill) return;
    if (!billLoaded.current) {
      // First load: memorize state, don't recompute.
      billLoaded.current = true;
      lastFingerprintRef.current = computeFingerprint;
      return;
    }
    if (!computeFingerprint) return;
    if (computeFingerprint === lastFingerprintRef.current) return;
    lastFingerprintRef.current = computeFingerprint;
    computeSettlement({ variables: { billId: id } });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computeFingerprint]);

  const handleContinueToSummary = () => {
    if (isDraft) {
      // Transition DRAFT to OPEN and navigate to summary page.
      publishBill({ variables: { billId: id } });
    } else {
      navigate(`/bill/${id}/summary`);
    }
  };

  const handleRenameStart = () => {
    setEditTitle(bill?.title ?? "");
    setIsEditingTitle(true);
  };

  const handleRenameSave = () => {
    const trimmed = editTitle.trim();
    if (!trimmed || trimmed === bill?.title) {
      setIsEditingTitle(false);
      return;
    }
    updateBill({ variables: { input: { billId: id, title: trimmed } } });
  };

  const handleDeleteBill = () => {
    ask({
      title: "Delete this bill?",
      description: "This will permanently delete the bill and all its data. This cannot be undone.",
      confirmLabel: "Delete",
      variant: "danger",
      onConfirm: () => deleteBill({ variables: { billId: id } }),
    });
  };

  const copyShareLink = async () => {
    const url = `${window.location.origin}/bill/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      addToast("success", "Link copied!");
    } catch {
      addToast("error", "Failed to copy link");
    }
  };

  // Calculations
  const format = (cents: number) => formatCurrency(cents, bill?.currency);

  const subtotalCents = useMemo(
    () => bill?.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0) ?? 0,
    [bill?.items],
  );

  const adjustmentSummary = useMemo(() => {
    const summary = { tax: 0, tip: 0, discount: 0 };
    for (const adjustment of bill?.adjustments ?? []) {
      if (adjustment.type === "TAX") summary.tax += adjustment.amountCents;
      if (adjustment.type === "TIP") summary.tip += adjustment.amountCents;
      if (adjustment.type === "DISCOUNT") summary.discount += adjustment.amountCents;
    }
    return summary;
  }, [bill?.adjustments]);

  const totalCents = subtotalCents + adjustmentSummary.tax + adjustmentSummary.tip - adjustmentSummary.discount;
  const payer = bill?.participants.find((participant) => participant.id === bill.payerParticipantId);
  const assignedItemCount = bill?.items.filter((item) => item.shares.some((share) => share.shareWeight > 0)).length ?? 0;
  const completionSteps = [
    { label: "Add people", done: (bill?.participants.length ?? 0) >= 2 },
    { label: "Set who paid", done: !!bill?.payerParticipantId },
    { label: "Add items", done: (bill?.items.length ?? 0) > 0 },
    { label: "Assign shares", done: (bill?.items.length ?? 0) > 0 && assignedItemCount === (bill?.items.length ?? 0) },
  ];
  const completedSteps = completionSteps.filter((step) => step.done).length;

  // Loading / Error states
  if (loading && !bill) {
    return (
      <Layout>
        <div className="bill-workspace-page">
          <div className="bill-workspace-header">
            <div>
              <Skeleton className="bill-skeleton-title" />
              <Skeleton className="bill-skeleton-subtitle" />
            </div>
          </div>
          <div className="bill-workspace-grid">
            <div className="bill-workspace-main">
              {[0, 1, 2].map((item) => (
                <div className="bill-section-v2" key={item}>
                  <Skeleton className="bill-skeleton-line short" />
                  <Skeleton className="bill-skeleton-block" />
                </div>
              ))}
            </div>
            <div className="bill-workspace-sidebar">
              <div className="bill-summary-card">
                <Skeleton className="bill-skeleton-line short" />
                <Skeleton className="bill-skeleton-block" />
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  if (error || !bill) {
    return (
      <Layout>
        <EmptyState
          icon={Receipt}
          title="Bill not found"
          description={error?.message || "This bill doesn't exist or you don't have access."}
          action={
            <Link to="/dashboard" className="empty-action">
              <ArrowLeft size={16} /> Back to Dashboard
            </Link>
          }
        />
      </Layout>
    );
  }

  // FINALIZED bills live on the summary page; redirect there immediately.
  if (bill.status === "FINALIZED") {
    navigate(`/bill/${id}/summary`, { replace: true });
    return null;
  }

  return (
    <Layout>
      <div className="bill-workspace-page">
        {/* Header */}
        <header className="bill-workspace-header">
          <Link to="/dashboard" className="back-btn" aria-label="Back to Dashboard">
            <ArrowLeft size={20} />
          </Link>

          <div className="bill-title-area">
            {isEditingTitle ? (
              <form onSubmit={(e) => { e.preventDefault(); handleRenameSave(); }} className="title-edit-form">
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value.slice(0, 80))}
                  onBlur={handleRenameSave}
                  onKeyDown={(e) => { if (e.key === "Escape") setIsEditingTitle(false); }}
                  autoFocus
                  aria-label="Bill title"
                  className="title-edit-input"
                  maxLength={80}
                />
                <span className="title-char-count">{editTitle.length}/80</span>
              </form>
            ) : (
              <h1
                className={`bill-title-text${!isFinalized ? " title-clickable" : ""}`}
                onClick={!isFinalized ? handleRenameStart : undefined}
                title={!isFinalized ? "Click to rename" : undefined}
              >
                {bill.title}
                {!isFinalized && <Edit3 size={14} className="edit-hint-icon" />}
              </h1>
            )}
            {isDraft && (
              <Badge tone="warning" className="bill-status-pill">
                <Edit3 size={12} /> Draft
              </Badge>
            )}
          </div>

          <div className="header-actions">
            <Button type="button" variant="quiet" size="icon" className="icon-btn" onClick={copyShareLink} title="Copy share link" aria-label="Copy share link">
              <Share2 size={18} />
            </Button>
            <Button type="button" variant="quiet" size="icon" className="icon-btn" onClick={() => refetch()} title="Refresh" aria-label="Refresh bill">
              <RefreshCw size={18} className={loading ? "spin" : ""} />
            </Button>
            {!isFinalized && (
              <Button type="button" variant="quiet" size="icon" className="icon-btn danger" onClick={handleDeleteBill} title="Delete bill" aria-label="Delete bill">
                <Trash2 size={18} />
              </Button>
            )}
          </div>
        </header>

        <div className="bill-workspace-grid">
          <div className="bill-workspace-main">

        {/* People */}
        <section className="bill-section-v2 people-section">
          <div className="section-label">
            <Users size={16} /> People
          </div>
          <div className="people-row">
            {bill.participants.map((p) => {
              const isPayer = p.id === bill.payerParticipantId;
              const isConfirmed = !!p.confirmedAt;
              return (
                <div key={p.id} className={`person-chip ${isPayer ? "is-payer" : ""} ${isConfirmed ? "is-confirmed" : ""}`}>
                  <div className={`person-avatar ${isConfirmed ? "done" : ""}`}>{isConfirmed ? <Check size={14} /> : p.displayName.charAt(0).toUpperCase()}</div>
                  <span className="person-name">{p.displayName}</span>
                  {isPayer && <span className="payer-tag">Paid</span>}
                  {isConfirmed && !isPayer && <span className="done-tag-sm">Done</span>}
                  {!isFinalized && !isPayer && (
                    <div className="person-actions">
                      <button type="button" className="chip-action" onClick={() => handleSetPayer(p.id)} title="Set as payer" aria-label={`Set ${p.displayName} as payer`}>
                        <CreditCard size={12} />
                      </button>
                      {bill.participants.length > 1 && (
                        <button type="button" className="chip-action danger" onClick={() => handleRemovePerson(p.id, p.displayName)} title="Remove" aria-label={`Remove ${p.displayName}`}>
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {!isFinalized && (
              showAddPerson ? (
                <form onSubmit={handleAddPerson} className="add-person-inline">
                  <input
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Name"
                    autoFocus
                    aria-label="Person name"
                    className="add-person-input"
                  />
                  <button type="submit" className="primary small" disabled={joining}>Add</button>
                  <button type="button" className="ghost small" onClick={() => { setShowAddPerson(false); setNewPersonName(""); }}>Cancel</button>
                </form>
              ) : (
                <button type="button" className="add-person-btn" onClick={() => setShowAddPerson(true)}>
                  <UserPlus size={16} /> Add person
                </button>
              )
            )}
          </div>
          {!bill.payerParticipantId && !isFinalized && (
            <p className="hint payer-hint">
              <CreditCard size={14} /> Tap the card icon to set who paid
            </p>
          )}
        </section>

        {/* Items */}
        <section className="bill-section-v2 items-section">
          <div className="section-label">
            <Receipt size={16} /> Items
            {bill.items.length > 0 && <span className="count-badge">{bill.items.length}</span>}
          </div>

          <ItemsList bill={bill} onChange={refetch} />

          {!isFinalized && (
            <div className="add-item-area">
              <QuickAddItem billId={bill.id} participants={bill.participants} currency={bill.currency} onDone={refetch} />
            </div>
          )}
        </section>

        {/* Adjustments */}
        <section className="bill-section-v2">
          <div className="section-label">
            <Calculator size={16} /> Tax, Tip & Discounts
          </div>
          <AdjustmentsForm bill={bill} onDone={refetch} />
        </section>

        {/* Receipt scan */}
        {!isFinalized && (
          <section className="bill-section-v2 receipt-section">
            <div className="section-label">
              <Camera size={16} /> Scan Receipt
            </div>
            {bill.receiptUrl ? (
              <div className="receipt-status">
                <CheckCircle size={16} className="success-icon" />
                <span>Receipt uploaded</span>
              </div>
            ) : (
              <ReceiptUploadPanel
                bill={bill}
                onDone={() => {
                  setReceiptJustUploaded(true);
                  refetch();
                }}
              />
            )}
          </section>
        )}

        {/* Scanned items */}
        <section className="bill-section-v2 receipt-review-section">
          <div className="section-label">
            <Receipt size={16} /> Receipt Review
          </div>
          <ReceiptItemsPanel bill={bill} onDone={refetch} justUploaded={receiptJustUploaded} />
        </section>

          </div>

          <aside className="bill-workspace-sidebar" aria-label="Bill summary">
            <section className="bill-summary-card">
              <div className="bill-summary-card-header">
                <div>
                  <span className="panel-kicker">Current total</span>
                  <strong>{format(totalCents)}</strong>
                </div>
                <Badge tone={isDraft ? "warning" : "accent"}>{isDraft ? "Draft" : "Open"}</Badge>
              </div>

              <div className="bill-total-rows">
                <div>
                  <span>Subtotal</span>
                  <strong>{format(subtotalCents)}</strong>
                </div>
                <div>
                  <span>Tax</span>
                  <strong>{format(adjustmentSummary.tax)}</strong>
                </div>
                <div>
                  <span>Tip</span>
                  <strong>{format(adjustmentSummary.tip)}</strong>
                </div>
                <div>
                  <span>Discount</span>
                  <strong>{adjustmentSummary.discount ? `-${format(adjustmentSummary.discount)}` : format(0)}</strong>
                </div>
              </div>
            </section>

            <section className="bill-progress-card">
              <div className="bill-progress-top">
                <span>Ready for settlement</span>
                <strong>{completedSteps}/{completionSteps.length}</strong>
              </div>
              <div className="bill-progress-track" aria-hidden="true">
                <span style={{ width: `${(completedSteps / completionSteps.length) * 100}%` }} />
              </div>
              <div className="bill-checklist">
                {completionSteps.map((step) => (
                  <div key={step.label} className={step.done ? "done" : ""}>
                    <CheckCircle size={15} aria-hidden="true" />
                    <span>{step.label}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bill-context-card">
              <div className="bill-context-row">
                <span>People</span>
                <strong>{bill.participants.length}</strong>
              </div>
              <div className="bill-context-row">
                <span>Items</span>
                <strong>{bill.items.length}</strong>
              </div>
              <div className="bill-context-row">
                <span>Paid by</span>
                <strong>{payer?.displayName ?? "Not set"}</strong>
              </div>
              {computing && (
                <p className="hint settlement-computing">
                  <RefreshCw size={13} className="spin" /> Refreshing settlement
                </p>
              )}
            </section>

            <section className="bill-side-actions">
              <p className="hint cta-hint">
                {bill.items.length === 0
                  ? "Add items to unlock the settlement summary."
                  : bill.participants.length < 2
                  ? "Add another person for a useful split."
                  : !bill.payerParticipantId
                  ? "Set who paid before settling up."
                  : "Review the final payback plan when you are ready."}
              </p>
              <Button
                type="button"
                variant={isDraft ? "primary" : "secondary"}
                size="lg"
                className="continue-to-summary-btn"
                onClick={handleContinueToSummary}
                disabled={publishing || bill.items.length === 0}
              >
                {publishing ? (
                  <><RefreshCw size={16} className="spin" /> Publishing...</>
                ) : (
                  <>View Summary <ArrowRight size={16} /></>
                )}
              </Button>
            </section>
          </aside>
        </div>

      </div>
      <ConfirmDialog {...dialogProps} />
    </Layout>
  );
}
