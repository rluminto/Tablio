import { useMutation, useQuery } from "@apollo/client";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { ArrowRightIcon as ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { CheckIcon as Check } from "@phosphor-icons/react/dist/csr/Check";
import { CheckCircleIcon as CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { CreditCardIcon as CreditCard } from "@phosphor-icons/react/dist/csr/CreditCard";
import { PencilSimpleIcon as Edit3 } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { ReceiptIcon as Receipt } from "@phosphor-icons/react/dist/csr/Receipt";
import { ArrowClockwiseIcon as RefreshCw } from "@phosphor-icons/react/dist/csr/ArrowClockwise";
import { ShareNetworkIcon as Share2 } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { TrashIcon as Trash2 } from "@phosphor-icons/react/dist/csr/Trash";
import { UserPlusIcon as UserPlus } from "@phosphor-icons/react/dist/csr/UserPlus";
import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { useRefetchOnFocus } from "../lib/useRefetchOnFocus";
import QuickAddItem from "../components/bill/QuickAddItem";
import ItemsList from "../components/bill/ItemsList";
import ReceiptPanel from "../components/bill/ReceiptPanel";
import AdjustmentsForm from "../components/bill/AdjustmentsForm";
import Layout from "../components/layout/Layout";
import BillStatus from "../components/ui/BillStatus";
import Button from "../components/ui/Button";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import {
  BILL_QUERY,
  JOIN_BILL,
  REMOVE_PARTICIPANT,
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
  const [addPersonError, setAddPersonError] = useState<string | null>(null);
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
  useRefetchOnFocus(refetch, !!bill);
  const isOwner = !!user && bill?.createdBy === user.id;

  // Mutations
  const [joinBill, { loading: joining }] = useMutation(JOIN_BILL, {
    onCompleted: () => {
      setNewPersonName("");
      setAddPersonError(null);
      setShowAddPerson(false);
      addToast("success", bill ? "Person added!" : "Joined the bill!");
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
    onError: (err) => {
      const isConflict = err.graphQLErrors.some((graphQLError) => graphQLError.extensions?.code === "CONFLICT");
      if (isConflict) {
        addToast("info", "This bill changed in another session. Refreshing latest version.");
        refetch();
        return;
      }
      addToast("error", err.message);
    },
  });

  const [deleteBill] = useMutation(DELETE_BILL, {
    onCompleted: () => {
      addToast("success", "Bill deleted");
      navigate("/dashboard");
    },
    onError: (err) => addToast("error", err.message),
  });

  const isFinalized = bill?.status === "FINALIZED";
  const [reviewingReceipt, setReviewingReceipt] = useState(false);
  const isDraft = bill?.status === "DRAFT";
  const currentParticipant = useMemo(
    () => (user ? bill?.participants.find((participant) => participant.userId === user.id) : undefined),
    [bill?.participants, user],
  );

  // Handlers
  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    const displayName = newPersonName.trim();
    if (!displayName) {
      setAddPersonError("Name is required.");
      return;
    }
    if (displayName.length > 80) {
      setAddPersonError("Name must be 80 characters or fewer.");
      return;
    }
    setAddPersonError(null);
    joinBill({ variables: { input: { billId: id, displayName } } });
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
    if (!bill) return;

    const trimmed = editTitle.trim();
    if (!trimmed || trimmed === bill.title) {
      setIsEditingTitle(false);
      return;
    }
    updateBill({ variables: { input: { billId: id, title: trimmed, expectedUpdatedAt: bill.updatedAt } } });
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
    const canRequestJoin = !!user && !user.isDemo &&
      error?.graphQLErrors.some(({ extensions }) => extensions?.code === "FORBIDDEN");
    return (
      <Layout>
        <EmptyState
          icon={Receipt}
          title="Bill not found"
          description={error?.message || "This bill doesn't exist or you don't have access."}
          action={canRequestJoin ? (
            <Button
              type="button"
              variant="primary"
              disabled={joining}
              onClick={() => joinBill({ variables: { input: { billId: id, displayName: user.name || "Participant" } } })}
            >
              {joining ? "Joining…" : "Join bill"}
            </Button>
          ) : (
            <Link to="/dashboard" className="empty-action">
              <ArrowLeft size={16} /> Back to Dashboard
            </Link>
          )}
        />
      </Layout>
    );
  }

  // FINALIZED bills live on the summary page; redirect there immediately.
  if (bill.status === "FINALIZED") {
    return <Navigate to={`/bill/${id}/summary`} replace />;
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
              <h1 className="bill-title-text">
                <button
                  type="button"
                  className={`bill-title-button${!isFinalized ? " title-clickable" : ""}`}
                  onClick={!isFinalized ? handleRenameStart : undefined}
                  title={!isFinalized ? "Click to rename" : undefined}
                  aria-label={`Rename bill ${bill.title}`}
                >
                  <span>{bill.title}</span>
                  {!isFinalized && <Edit3 size={14} className="edit-hint-icon" />}
                </button>
              </h1>
            )}
            <BillStatus status={bill.status} />
          </div>

          <div className="header-actions">
            {!isDraft && !user?.isDemo && (
              <Button type="button" variant="quiet" size="icon" className="icon-btn" onClick={copyShareLink} title="Copy share link" aria-label="Copy share link">
                <Share2 size={18} />
              </Button>
            )}
            <Button type="button" variant="quiet" size="icon" className="icon-btn" onClick={() => refetch()} title="Refresh" aria-label="Refresh bill">
              <RefreshCw size={18} className={loading ? "spin" : ""} />
            </Button>
            {!isFinalized && isOwner && (
              <Button type="button" variant="quiet" size="icon" className="icon-btn danger" onClick={handleDeleteBill} title="Delete bill" aria-label="Delete bill">
                <Trash2 size={18} />
              </Button>
            )}
          </div>
        </header>

        <div className="bill-workspace-grid">
          <div className="bill-workspace-main">

            <section className="bill-section-v2 items-section">
              {!reviewingReceipt && <div className="section-label">
                <h2>Items</h2>
                {bill.items.length > 0 && <span className="count-badge">{bill.items.length}</span>}
              </div>}

              {!isFinalized && (
                <ReceiptPanel
                  key={bill.id}
                  billId={bill.id}
                  billUpdatedAt={bill.updatedAt}
                  currency={bill.currency}
                  onBillChanged={refetch}
                  onViewSummary={handleContinueToSummary}
                  onReviewingChange={setReviewingReceipt}
                  canViewSummary={!publishing && bill.items.length > 0}
                />
              )}

              {!reviewingReceipt && <ItemsList bill={bill} onChange={refetch} />}
              {!isFinalized && !reviewingReceipt && (
                <div className="add-item-area">
                  <QuickAddItem
                    billId={bill.id}
                    billUpdatedAt={bill.updatedAt}
                    participants={bill.participants}
                    currency={bill.currency}
                    onDone={refetch}
                  />
                </div>
              )}
            </section>

          </div>

          <aside className="bill-workspace-sidebar" aria-label="Bill summary">
            <section className="bill-section-v2 people-section">
              <div className="section-label">
                <h2>People</h2>
              </div>
              <div className="people-row">
                {bill.participants.map((p) => {
                  const isPayer = p.id === bill.payerParticipantId;
                  const isConfirmed = !!p.confirmedAt;
                  const isCurrentUser = p.id === currentParticipant?.id;
                  return (
                    <div key={p.id} className={`person-chip ${isPayer ? "is-payer" : ""} ${isConfirmed ? "is-confirmed" : ""} ${isCurrentUser ? "is-current-user" : ""}`}>
                      <div className={`person-avatar ${isConfirmed ? "done" : ""}`}>{isConfirmed ? <Check size={14} /> : p.displayName.charAt(0).toUpperCase()}</div>
                      <span className="person-name">{p.displayName}</span>
                      {isCurrentUser && <span className="you-tag">You</span>}
                      {isPayer && <span className="payer-tag">Paid</span>}
                      {isConfirmed && !isPayer && <span className="done-tag-sm">Done</span>}
                      {!isFinalized && !isPayer && (
                        <div className="person-actions">
                          <button type="button" className="chip-action" onClick={() => handleSetPayer(p.id)} title="Set as payer" aria-label={`Set ${p.displayName} as payer`}>
                            <CreditCard size={12} />
                          </button>
                          {bill.participants.length > 1 && (isOwner || isCurrentUser) && (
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
                        onChange={(e) => {
                          setNewPersonName(e.target.value.slice(0, 80));
                          if (addPersonError) setAddPersonError(null);
                        }}
                        placeholder="Name"
                        autoFocus
                        aria-label="Person name"
                        aria-invalid={!!addPersonError || undefined}
                        aria-describedby={addPersonError ? "add-person-error" : undefined}
                        className="add-person-input"
                        maxLength={80}
                      />
                      <button type="submit" className="primary small" disabled={joining}>Add</button>
                      <button type="button" className="ghost small" onClick={() => { setShowAddPerson(false); setNewPersonName(""); setAddPersonError(null); }}>Cancel</button>
                      {addPersonError && (
                        <p id="add-person-error" className="hint error add-person-error">
                          {addPersonError}
                        </p>
                      )}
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
                  <CreditCard size={14} /> Choose who covered the bill.
                </p>
              )}
            </section>

            {!reviewingReceipt && <>
            <section className="bill-section-v2">
              <div className="section-label">
                <h2>Tax, tip and discounts</h2>
              </div>
              <AdjustmentsForm bill={bill} onDone={refetch} />
            </section>

            <section className="bill-summary-card">
              <div className="bill-summary-card-header">
                <div>
                  <span className="panel-kicker">Current total</span>
                  <strong>{format(totalCents)}</strong>
                </div>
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
            </>}
          </aside>
        </div>

      </div>
      <ConfirmDialog {...dialogProps} />
    </Layout>
  );
}
