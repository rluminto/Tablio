import { useMutation, useQuery } from "@apollo/client";
import { computeBillTotals, distributeProportional } from "@tablio/shared";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle,
  Copy,
  CreditCard,
  Edit3,
  Lock,
  Receipt,
  RefreshCw,
  Share2,
  Users,
} from "lucide-react";
import { useMemo } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { useRefetchOnFocus } from "../lib/useRefetchOnFocus";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import {
  BILL_QUERY,
  COMPUTE_SETTLEMENT,
  CONFIRM_PARTICIPANT,
} from "../graphql/bill";
import { FINALIZE_BILL } from "../graphql/dashboard";
import { formatCurrency } from "../lib/currency";
import { Bill } from "../types/bill";

function formatAdjustmentType(type: string) {
  return type.charAt(0) + type.slice(1).toLowerCase();
}

export default function BillSummaryPage() {
  const { billId } = useParams<{ billId: string }>();
  const id = billId ?? "";
  const { addToast } = useToast();
  const { user } = useAuth();
  const { ask, dialogProps } = useConfirm();

  const { data, loading, error, refetch } = useQuery<{ bill: Bill }>(BILL_QUERY, {
    variables: { id },
    skip: !id,
    fetchPolicy: "cache-and-network",
  });

  const bill = data?.bill;
  useDocumentTitle(bill?.title ? `${bill.title} - Summary` : "Summary");
  useRefetchOnFocus(refetch, !!bill);

  const [computeSettlement, { loading: computing }] = useMutation(COMPUTE_SETTLEMENT, {
    onCompleted: () => {
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [finalizeBill, { loading: finalizing }] = useMutation(FINALIZE_BILL, {
    onCompleted: () => {
      addToast("success", "Bill marked as settled!");
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [confirmParticipant, { loading: confirming }] = useMutation(CONFIRM_PARTICIPANT, {
    onCompleted: () => {
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const isFinalized = bill?.status === "FINALIZED";
  const myParticipant = bill?.participants.find((participant) => participant.userId === user?.id);
  const iAmPayer = !!myParticipant && myParticipant.id === bill?.payerParticipantId;
  const payer = bill?.participants.find((participant) => participant.id === bill.payerParticipantId);
  const canRecordGuestPayments = !!user && bill?.createdBy === user.id && !payer?.userId;
  const allConfirmed = bill?.participants.every((participant) => participant.confirmedAt) ?? false;
  const confirmedCount = bill?.participants.filter((participant) => participant.confirmedAt).length ?? 0;
  const confirmedPercent = bill?.participants.length
    ? Math.round((confirmedCount / bill.participants.length) * 100)
    : 0;
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/bill/${id}` : `/bill/${id}`;

  const format = (cents: number) => formatCurrency(cents, bill?.currency);

  const subtotalCents = useMemo(
    () => bill?.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0) ?? 0,
    [bill?.items],
  );

  const adjustmentsCents = useMemo(
    () =>
      bill?.adjustments.reduce((sum, adjustment) => {
        return sum + (adjustment.type === "DISCOUNT" ? -adjustment.amountCents : adjustment.amountCents);
      }, 0) ?? 0,
    [bill?.adjustments],
  );

  const totalCents = subtotalCents + adjustmentsCents;

  const settlementTotalCents = useMemo(
    () => bill?.settlements.reduce((sum, settlement) => sum + settlement.amountCents, 0) ?? 0,
    [bill?.settlements],
  );

  const participantMap = useMemo(() => {
    return new Map((bill?.participants ?? []).map((participant) => [participant.id, participant]));
  }, [bill?.participants]);

  const personBreakdown = useMemo(() => {
    if (!bill?.items.length || bill.items.some((item) => !item.shares.some((share) => share.shareWeight > 0))) return [];
    const itemAllocations = bill.items.map((item) => ({
      name: item.name,
      amounts: distributeProportional(
        item.unitPriceCents * item.quantity,
        item.shares.map(({ participantId, shareWeight }) => ({ participantId, weight: shareWeight })),
      ),
    }));
    const totals = computeBillTotals(
      bill.items,
      bill.items.flatMap((item) => item.shares.map((share) => ({ ...share, itemId: item.id }))),
      bill.adjustments,
      bill.participants.map(({ id }) => id),
      bill.roundingStrategy,
    );
    return bill.participants.map((participant) => {
      const items = itemAllocations.flatMap(({ name, amounts }) =>
        participant.id in amounts ? [{ name, amount: amounts[participant.id] }] : [],
      );
      const itemTotal = items.reduce((sum, item) => sum + item.amount, 0);
      const total = totals[participant.id] ?? 0;
      return { participant, items, itemTotal, adjustmentShare: total - itemTotal, total };
    });
  }, [bill]);
  const noTransfersNeeded = !!payer && personBreakdown.length > 0 &&
    personBreakdown.every(({ participant, total }) => participant.id === payer.id || total === 0);
  const settlementReady = !!bill?.settlements.length || noTransfersNeeded;

  const readinessSteps = useMemo(
    () => [
      {
        label: "People",
        meta: `${bill?.participants.length ?? 0}`,
        done: (bill?.participants.length ?? 0) >= 2,
      },
      {
        label: "Payer",
        meta: payer?.displayName ?? "Needed",
        done: !!bill?.payerParticipantId,
      },
      {
        label: "Settlement",
        meta: `${bill?.settlements.length ?? 0}`,
        done: settlementReady,
      },
      {
        label: "Confirmed",
        meta: `${confirmedCount}/${bill?.participants.length ?? 0}`,
        done: isFinalized || allConfirmed,
      },
    ],
    [
      allConfirmed,
      bill?.participants.length,
      bill?.payerParticipantId,
      bill?.settlements.length,
      confirmedCount,
      isFinalized,
      payer?.displayName,
      settlementReady,
    ],
  );

  const readinessComplete = readinessSteps.filter((step) => step.done).length;

  const handleToggleConfirm = (participantId: string) => {
    confirmParticipant({ variables: { billId: id, participantId } });
  };

  const handleComputeSettlement = () => {
    computeSettlement({ variables: { billId: id } });
  };

  const handleSettle = () => {
    ask({
      title: "Mark as settled?",
      description: allConfirmed
        ? "Everyone has confirmed. This locks the bill so no further changes can be made."
        : "Not everyone has confirmed yet, but the payer can still settle the bill now.",
      confirmLabel: "Mark as settled",
      onConfirm: () => finalizeBill({ variables: { billId: id } }),
    });
  };

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      addToast("success", "Link copied!");
    } catch {
      addToast("error", "Failed to copy link");
    }
  };

  if (loading && !bill) {
    return (
      <Layout>
        <div className="summary-workspace-page">
          <div className="summary-workspace-header">
            <Skeleton className="bill-skeleton-title" />
            <Skeleton className="bill-skeleton-subtitle" />
          </div>
          <div className="summary-workspace-grid">
            <div className="summary-workspace-main">
              <Skeleton className="summary-skeleton-hero" />
              <Skeleton className="summary-skeleton-panel" />
              <Skeleton className="summary-skeleton-panel" />
            </div>
            <div className="summary-workspace-sidebar">
              <Skeleton className="summary-skeleton-side" />
              <Skeleton className="summary-skeleton-side" />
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

  if (bill.status === "DRAFT") {
    return <Navigate to={`/bill/${id}`} replace />;
  }

  return (
    <Layout>
      <div className="summary-workspace-page">
        <header className="summary-workspace-header">
          <Link to={`/bill/${id}`} className="back-btn" aria-label="Back to edit bill">
            <ArrowLeft size={20} />
          </Link>

          <div className="bill-title-area">
            <h1 className="bill-title-text">{bill.title}</h1>
            <Badge tone={isFinalized ? "success" : "accent"} className="summary-status-badge">
              {isFinalized ? (
                <>
                  <Lock size={12} /> Settled
                </>
              ) : (
                <>
                  <RefreshCw size={12} /> Active
                </>
              )}
            </Badge>
          </div>

          <div className="header-actions">
            {!isFinalized && (
              <Link
                to={`/bill/${id}`}
                className="summary-action-link"
                title="Edit bill"
                aria-label="Edit bill"
              >
                <Edit3 size={18} />
              </Link>
            )}
            {!user?.isDemo && <Button
              type="button"
              variant="quiet"
              size="icon"
              className="icon-btn"
              onClick={copyShareLink}
              title="Copy share link"
              aria-label="Copy share link"
            >
              <Share2 size={18} />
            </Button>}
          </div>
        </header>

        <div className="summary-workspace-grid">
          <div className="summary-workspace-main">
            <section className="summary-hero-panel">
              <div className="summary-hero-copy">
                <span className="panel-kicker">Total bill</span>
                <strong>{format(totalCents)}</strong>
                <p>
                  {bill.items.length} {bill.items.length === 1 ? "item" : "items"} split across{" "}
                  {bill.participants.length} {bill.participants.length === 1 ? "person" : "people"}.
                </p>
              </div>
              <div className="summary-hero-metrics" aria-label="Summary metrics">
                <div>
                  <span>Paid by</span>
                  <strong>{payer?.displayName ?? "Not set"}</strong>
                </div>
                <div>
                  <span>Payback total</span>
                  <strong>{format(settlementTotalCents)}</strong>
                </div>
                <div>
                  <span>Confirmed</span>
                  <strong>{confirmedPercent}%</strong>
                </div>
              </div>
            </section>

            <section className="bill-section-v2 settlement-section-v2 summary-priority-section" aria-live="polite">
              <div className="section-label">
                <Calculator size={16} /> Who pays whom
                {computing && (
                  <span className="settlement-computing">
                    <RefreshCw size={12} className="spin" /> Updating...
                  </span>
                )}
              </div>

              {!bill.payerParticipantId ? (
                <div className="summary-empty-action">
                  <CreditCard size={20} />
                  <div>
                    <strong>No payer set</strong>
                    <p>Go back and choose who covered the bill.</p>
                  </div>
                  <Link to={`/bill/${id}`} className="summary-inline-link">
                    Edit bill <ArrowRight size={14} />
                  </Link>
                </div>
              ) : bill.items.length === 0 ? (
                <div className="summary-empty-action">
                  <Receipt size={20} />
                  <div>
                    <strong>No items yet</strong>
                    <p>Add at least one item before calculating settlement.</p>
                  </div>
                  <Link to={`/bill/${id}`} className="summary-inline-link">
                    Add items <ArrowRight size={14} />
                  </Link>
                </div>
              ) : !personBreakdown.length ? (
                <div className="summary-empty-action">
                  <Receipt size={20} />
                  <div>
                    <strong>Some items need shares</strong>
                    <p>Assign each item to at least one person before settling.</p>
                  </div>
                  <Link to={`/bill/${id}`} className="summary-inline-link">Edit bill <ArrowRight size={14} /></Link>
                </div>
              ) : noTransfersNeeded && bill.settlements.length === 0 ? (
                <div className="summary-empty-action">
                  <CheckCircle size={20} />
                  <strong>No transfers needed</strong>
                </div>
              ) : bill.settlements.length === 0 ? (
                <div className="summary-empty-action">
                  <Calculator size={20} />
                  <div>
                    <strong>Settlement is ready to calculate</strong>
                    <p>Create the cleanest payback plan from the current splits.</p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleComputeSettlement}
                    disabled={computing}
                  >
                    <RefreshCw size={14} className={computing ? "spin" : ""} /> Calculate
                  </Button>
                </div>
              ) : (
                <div className="settlement-flow-list">
                  {bill.settlements.map((settlement) => {
                    const from = participantMap.get(settlement.fromParticipantId);
                    const to = participantMap.get(settlement.toParticipantId);

                    return (
                      <div key={settlement.id} className="settlement-flow-row">
                        <div className="settlement-party">
                          <div className="person-avatar small">
                            {from?.displayName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span>Pays</span>
                            <strong>{from?.displayName ?? "Someone"}</strong>
                          </div>
                        </div>
                        <span className="settlement-flow-arrow" aria-hidden="true">
                          <ArrowRight size={15} />
                        </span>
                        <div className="settlement-party">
                          <div className="person-avatar small">
                            {to?.displayName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span>Receives</span>
                            <strong>{to?.displayName ?? "Someone"}</strong>
                          </div>
                        </div>
                        <strong className="settlement-flow-amount">{format(settlement.amountCents)}</strong>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {bill.items.length > 0 && personBreakdown.length > 0 && (
              <section className="bill-section-v2 breakdown-section">
                <div className="section-label">
                  <Users size={16} /> Per-person breakdown
                  <span className="confirmed-count">
                    {confirmedCount}/{bill.participants.length} confirmed
                  </span>
                </div>
                <div className="summary-breakdown-grid">
                  {personBreakdown.map(({ participant, items, adjustmentShare, total }) => {
                    const isConfirmed = !!participant.confirmedAt;
                    const isMe = participant.userId === user?.id;
                    const canToggle = !isFinalized && settlementReady && (isMe || iAmPayer || canRecordGuestPayments);

                    return (
                      <details
                        key={participant.id}
                        className={`summary-breakdown-card ${isConfirmed ? "confirmed" : ""} ${isMe ? "is-me" : ""}`}
                        open={personBreakdown.length <= 4 || isMe}
                      >
                        <summary className="summary-breakdown-header">
                          <div className="summary-breakdown-person">
                            <div className={`person-avatar small ${isConfirmed ? "done" : ""}`}>
                              {isConfirmed ? <Check size={12} /> : participant.displayName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <strong>{participant.displayName}</strong>
                              <span>
                                {participant.id === bill.payerParticipantId ? "Paid the bill" : "Owes share"}
                                {isMe ? " - you" : ""}
                              </span>
                            </div>
                          </div>
                          <div className="summary-breakdown-total">
                            <strong>{format(total)}</strong>
                            {isConfirmed && <Badge tone="success">Done</Badge>}
                          </div>
                        </summary>

                        <div className="summary-breakdown-details">
                          {items.length === 0 ? (
                            <p className="hint">No items assigned</p>
                          ) : (
                            <ul className="breakdown-items">
                              {items.map((item, index) => (
                                <li key={`${item.name}-${index}`}>
                                  <span>{item.name}</span>
                                  <span>{format(item.amount)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {adjustmentShare !== 0 && (
                            <div className="breakdown-adj">
                              <span>{bill.roundingStrategy === "CENT" ? "Tax, tip, discounts" : "Adjustments and rounding"}</span>
                              <span>
                                {adjustmentShare > 0 ? "+" : "-"}
                                {format(Math.abs(adjustmentShare))}
                              </span>
                            </div>
                          )}
                          {canToggle && (
                            <Button
                              type="button"
                              variant={isConfirmed ? "secondary" : "primary"}
                              size="sm"
                              className="summary-confirm-btn"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleToggleConfirm(participant.id);
                              }}
                              disabled={confirming}
                            >
                              <Check size={14} />
                              {isConfirmed
                                ? "Undo done"
                                : isMe
                                ? "I'm done"
                                : `Mark ${participant.displayName} done`}
                            </Button>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <aside className="summary-workspace-sidebar" aria-label="Summary controls">
            <section className="bill-summary-card summary-total-card">
              <div className="bill-summary-card-header">
                <div>
                  <span className="panel-kicker">Bill total</span>
                  <strong>{format(totalCents)}</strong>
                </div>
                <Badge tone={isFinalized ? "success" : "info"}>{isFinalized ? "Locked" : "Open"}</Badge>
              </div>

              <div className="summary-total-rows">
                <div>
                  <span>Subtotal</span>
                  <strong>{format(subtotalCents)}</strong>
                </div>
                {bill.adjustments.map((adjustment) => (
                  <div key={adjustment.id}>
                    <span>{formatAdjustmentType(adjustment.type)}</span>
                    <strong className={adjustment.type === "DISCOUNT" ? "discount" : ""}>
                      {adjustment.type === "DISCOUNT" ? "-" : "+"}
                      {format(adjustment.amountCents)}
                    </strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="bill-progress-card summary-ready-card">
              <div className="bill-progress-top">
                <span>Ready to close</span>
                <strong>{readinessComplete}/{readinessSteps.length}</strong>
              </div>
              <div className="bill-progress-track" aria-hidden="true">
                <span style={{ width: `${(readinessComplete / readinessSteps.length) * 100}%` }} />
              </div>
              <div className="summary-checklist">
                {readinessSteps.map((step) => (
                  <div key={step.label} className={step.done ? "done" : ""}>
                    <CheckCircle size={15} aria-hidden="true" />
                    <span>{step.label}</span>
                    <strong>{step.meta}</strong>
                  </div>
                ))}
              </div>
            </section>

            {!user?.isDemo && <section className="bill-context-card summary-share-card">
              <div className="section-label">
                <Share2 size={15} /> Share link
              </div>
              <div className="summary-share-row">
                <input
                  value={shareUrl}
                  readOnly
                  onClick={(event) => event.currentTarget.select()}
                  aria-label="Share URL"
                  className="share-input"
                />
                <Button type="button" variant="secondary" size="icon" onClick={copyShareLink} aria-label="Copy share link">
                  <Copy size={15} />
                </Button>
              </div>
            </section>}

            <section className="bill-side-actions summary-settle-card">
              {isFinalized ? (
                <div className="summary-finalized">
                  <CheckCircle size={18} />
                  <div>
                    <strong>This bill is settled</strong>
                    <span>No more edits are available.</span>
                  </div>
                </div>
              ) : !settlementReady ? (
                <>
                  <p className="hint cta-hint">Calculate settlement before asking everyone to confirm.</p>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={handleComputeSettlement}
                    disabled={computing || !bill.payerParticipantId || personBreakdown.length === 0}
                  >
                    <RefreshCw size={16} className={computing ? "spin" : ""} /> Calculate settlement
                  </Button>
                </>
              ) : allConfirmed ? (
                <>
                  <p className="settle-ready">
                    <CheckCircle size={16} /> Everyone has confirmed.
                  </p>
                  <Button type="button" variant="primary" size="lg" onClick={handleSettle} disabled={finalizing}>
                    <Lock size={16} /> Mark as settled
                  </Button>
                </>
              ) : iAmPayer ? (
                <>
                  <p className="hint cta-hint">
                    {confirmedCount}/{bill.participants.length} confirmed. As payer, you can settle now.
                  </p>
                  <Button type="button" variant="secondary" size="lg" onClick={handleSettle} disabled={finalizing}>
                    <Lock size={16} /> Settle anyway
                  </Button>
                </>
              ) : (
                <p className="hint cta-hint">
                  Waiting for confirmation from {bill.participants.length - confirmedCount}{" "}
                  {bill.participants.length - confirmedCount === 1 ? "person" : "people"}.
                </p>
              )}
            </section>
          </aside>
        </div>
      </div>
      <ConfirmDialog {...dialogProps} />
    </Layout>
  );
}
