import { useMutation, useQuery } from "@apollo/client";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle,
  Clock,
  CircleAlert,
  Edit3,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Button from "../components/ui/Button";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import CurrencySelect from "../components/ui/CurrencySelect";
import EmptyState from "../components/ui/EmptyState";
import MetricCard from "../components/ui/MetricCard";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import { CREATE_BILL } from "../graphql/bill";
import { BILLS_QUERY, DEMO_RECEIPT_EXAMPLES } from "../graphql/dashboard";
import { useAuth } from "../lib/auth-context";
import { DEFAULT_CURRENCY, formatCurrency } from "../lib/currency";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { Bill } from "../types/bill";

const BILLS_PAGE_SIZE = 24;
const CREATE_DIALOG_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getDialogFocusableElements(container: HTMLElement | null) {
  if (!container) return [];

  return Array.from(container.querySelectorAll<HTMLElement>(CREATE_DIALOG_FOCUSABLE_SELECTOR)).filter(
    (element) => element.offsetParent !== null || element === document.activeElement,
  );
}

interface BillSummary {
  id: string;
  title: string;
  currency: string;
  status: "DRAFT" | "OPEN" | "FINALIZED";
  roundingStrategy: string;
  createdAt: string;
  payerParticipantId?: string | null;
  myShareCents?: number | null;
  participants: { id: string; displayName: string; userId?: string | null; confirmedAt?: string | null }[];
  settlements: { id: string; fromParticipantId: string; toParticipantId: string; amountCents: number }[];
}

interface GroupSummary {
  id: string;
  name: string;
  members: { id: string; displayName: string; userId: string; user: { id: string; name: string | null } }[];
}

interface DemoReceiptExample {
  id: string;
  title: string;
  status: BillSummary["status"];
  kind: "BALANCED" | "NEEDS_REVIEW";
  applied: boolean;
}

export default function DashboardPage() {
  useDocumentTitle("Dashboard");
  const [filter, setFilter] = useState<"all" | "draft" | "open" | "finalized">("all");
  const [search, setSearch] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newBillTitle, setNewBillTitle] = useState("");
  const [newBillCurrency, setNewBillCurrency] = useState(DEFAULT_CURRENCY);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const createDialogRef = useRef<HTMLDivElement>(null);
  const createDialogTriggerRef = useRef<HTMLElement | null>(null);
  const createDialogTitleId = useId();
  const createDialogDescId = useId();
  const { addToast } = useToast();
  const { dialogProps } = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { data: demo, loading: loadingDemo, error: demoError, refetch: refetchDemo } = useQuery<{
    demoReceiptExamples: DemoReceiptExample[];
  }>(DEMO_RECEIPT_EXAMPLES, { skip: !user?.isDemo, fetchPolicy: "cache-and-network" });
  const demoReceipts = demo?.demoReceiptExamples ?? [];

  const { data, loading, error, fetchMore, refetch } = useQuery(BILLS_QUERY, {
    variables: { limit: BILLS_PAGE_SIZE, offset: 0 },
    fetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
  });

  const [createBill, { loading: creating }] = useMutation<{ createBill: Bill }>(CREATE_BILL, {
    onCompleted: (result) => {
      addToast("success", "Bill created!");
      setShowCreateDialog(false);
      setNewBillTitle("");
      setNewBillCurrency(DEFAULT_CURRENCY);
      setSelectedGroupId("");
      navigate(`/bill/${result.createBill.id}`);
    },
    onError: (err) => addToast("error", err.message),
  });

  const closeCreateDialog = useCallback(() => {
    setShowCreateDialog(false);
    window.setTimeout(() => createDialogTriggerRef.current?.focus(), 0);
  }, []);

  const handleNewBill = useCallback(() => {
    createDialogTriggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShowCreateDialog(true);
    setNewBillTitle("");
    setNewBillCurrency(DEFAULT_CURRENCY);
    setSelectedGroupId("");
    setTimeout(() => titleInputRef.current?.focus(), 50);
  }, []);

  useEffect(() => {
    const openCreateBill = () => handleNewBill();
    window.addEventListener("tablio:new-bill", openCreateBill);

    const routeState = location.state as { openCreateBill?: boolean } | null;
    if (routeState?.openCreateBill) {
      handleNewBill();
      navigate(location.pathname, { replace: true });
    }

    return () => window.removeEventListener("tablio:new-bill", openCreateBill);
  }, [handleNewBill, location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!showCreateDialog) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !creating) {
        closeCreateDialog();
        return;
      }

      if (event.key === "Tab") {
        const focusableElements = getDialogFocusableElements(createDialogRef.current);
        if (!focusableElements.length) {
          event.preventDefault();
          createDialogRef.current?.focus();
          return;
        }

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
          return;
        }

        if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeCreateDialog, creating, showCreateDialog]);

  const handleCreateSubmit = () => {
    const title = newBillTitle.trim() || "Untitled Bill";
    createBill({
      variables: {
        input: {
          title,
          currency: newBillCurrency,
          roundingStrategy: "CENT",
          ...(selectedGroupId ? { groupId: selectedGroupId } : {}),
        },
      },
    });
  };

  const bills = (data?.bills ?? []) as BillSummary[];
  const groups = (data?.groups ?? []) as GroupSummary[];
  const me = data?.me;
  const [hasMoreBills, setHasMoreBills] = useState(true);
  const [loadingMoreBills, setLoadingMoreBills] = useState(false);

  useEffect(() => {
    setHasMoreBills(bills.length >= BILLS_PAGE_SIZE && bills.length % BILLS_PAGE_SIZE === 0);
  }, [bills.length]);

  const handleLoadMoreBills = async () => {
    if (loadingMoreBills) return;
    setLoadingMoreBills(true);
    try {
      const result = await fetchMore({
        variables: { limit: BILLS_PAGE_SIZE, offset: bills.length },
        updateQuery: (previous, { fetchMoreResult }) => {
          const nextBills = fetchMoreResult?.bills ?? [];
          setHasMoreBills(nextBills.length === BILLS_PAGE_SIZE);
          if (!nextBills.length) return previous;

          const seen = new Set((previous.bills ?? []).map((bill: BillSummary) => bill.id));
          return {
            ...fetchMoreResult,
            groups: previous.groups,
            me: previous.me,
            bills: [
              ...(previous.bills ?? []),
              ...nextBills.filter((bill: BillSummary) => !seen.has(bill.id)),
            ],
          };
        },
      });
      setHasMoreBills((result.data?.bills?.length ?? 0) === BILLS_PAGE_SIZE);
    } catch (err) {
      addToast("error", err instanceof Error ? err.message : "Could not load more bills");
    } finally {
      setLoadingMoreBills(false);
    }
  };

  const filteredBills = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return bills.filter((bill) => {
      if (filter === "draft" && bill.status !== "DRAFT") return false;
      if (filter === "open" && bill.status !== "OPEN") return false;
      if (filter === "finalized" && bill.status !== "FINALIZED") return false;
      if (normalizedSearch && !bill.title.toLowerCase().includes(normalizedSearch)) return false;
      return true;
    });
  }, [bills, filter, search]);

  const stats = useMemo(() => {
    const draft = bills.filter((b) => b.status === "DRAFT").length;
    const open = bills.filter((b) => b.status === "OPEN").length;
    const finalized = bills.filter((b) => b.status === "FINALIZED").length;
    const uniqueNames = new Set(bills.flatMap((b) => b.participants.map((p) => p.displayName)));
    return { total: bills.length, draft, open, finalized, totalParticipants: uniqueNames.size };
  }, [bills]);

  const starterSteps = useMemo(() => {
    const billLabel = stats.total === 1 ? "1 bill" : `${stats.total} bills`;
    const peopleLabel = stats.totalParticipants === 1 ? "1 person" : `${stats.totalParticipants} people`;
    const settledLabel = stats.finalized === 1 ? "1 settled" : `${stats.finalized} settled`;

    return [
      {
        icon: Receipt,
        label: "Create",
        detail: stats.total > 0 ? billLabel : "New bill",
        done: stats.total > 0,
      },
      {
        icon: Users,
        label: "Assign",
        detail: stats.totalParticipants > 0 ? peopleLabel : "People and items",
        done: stats.totalParticipants > 0,
      },
      {
        icon: CheckCircle,
        label: "Settle",
        detail: stats.finalized > 0 ? settledLabel : stats.open > 0 ? "Ready to review" : "Final summary",
        done: stats.finalized > 0,
      },
    ];
  }, [stats]);

  const emptyState = useMemo(() => {
    const normalizedSearch = search.trim();

    if (normalizedSearch) {
      return {
        icon: Search,
        title: "No bills match your search",
        description: `Try another title or clear "${normalizedSearch}" to see everything again.`,
        action: (
          <Button variant="secondary" onClick={() => setSearch("")}>
            <X size={16} />
            Clear search
          </Button>
        ),
      };
    }

    if (filter !== "all") {
      const copy = {
        draft: {
          icon: Edit3,
          title: "No draft bills",
          description: "Everything has either been opened for review or settled.",
        },
        open: {
          icon: Clock,
          title: "No active bills",
          description: "Nice and tidy. Drafts and settled bills are still available in the other views.",
        },
        finalized: {
          icon: CheckCircle,
          title: "No settled bills yet",
          description: "Finalized bills will collect here after everyone has reviewed the split.",
        },
      }[filter];

      return {
        ...copy,
        action: (
          <div className="empty-state-actions">
            <Button variant="secondary" onClick={() => setFilter("all")}>
              Show all bills
            </Button>
            <Button variant="primary" onClick={handleNewBill}>
              <Plus size={16} />
              New bill
            </Button>
          </div>
        ),
      };
    }

    return {
      icon: Sparkles,
      title: "Your first split starts here",
      description: "Create a bill, add the people at the table, then assign items and settle up cleanly.",
      action: (
        <Button variant="primary" onClick={handleNewBill}>
          <Sparkles size={16} />
          Create your first bill
        </Button>
      ),
    };
  }, [filter, handleNewBill, search]);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  const getParticipantAvatars = (participants: BillSummary["participants"]) => {
    const maxShow = 3;
    const shown = participants.slice(0, maxShow);
    const remaining = participants.length - maxShow;
    
    return { shown, remaining };
  };

  return (
    <Layout>
      <div className="dashboard">
        <PageHeader
          title="Your bills"
          description={
            user?.isDemo
              ? "Explore sample receipts and settlements in your private demo."
              : me
              ? `Welcome back, ${me.name || me.email?.split("@")[0] || "there"}. Track drafts, settle active bills, and keep group expenses moving.`
              : "Track drafts, settle active bills, and keep group expenses moving."
          }
          actions={
            <Button variant="primary" size="lg" onClick={handleNewBill} disabled={creating}>
              <Plus size={18} />
              <span>{creating ? "Creating..." : "New bill"}</span>
            </Button>
          }
        />

        {user?.isDemo && (demoReceipts.length > 0 || loadingDemo || demoError) ? (
          <section className="demo-receipts" aria-labelledby="demo-receipts-title" aria-busy={loadingDemo}>
            <header>
              <h2 id="demo-receipts-title">Try a receipt</h2>
              <p>Review a preloaded example, add its items, and see who pays whom.</p>
            </header>
            {demoReceipts.length > 0 ? (
              <ul className="demo-receipt-list">
                {demoReceipts.map(({ id, title, status, kind, applied }) => {
                  const settled = status === "FINALIZED";
                  const showSummary = settled || (applied && status === "OPEN");
                  const needsReview = kind === "NEEDS_REVIEW" && !applied && !settled;
                  const StateIcon = needsReview ? CircleAlert : CheckCircle;
                  return (
                    <li key={id}>
                      <Link to={`/bill/${id}${showSummary ? "/summary" : "#receipt"}`} className="demo-receipt-link">
                        <div className="demo-receipt-label">
                          <strong>{title}</strong>
                          <span className={needsReview ? "demo-receipt-warning" : "demo-receipt-balanced"}>
                            <StateIcon aria-hidden="true" size={15} />
                            {settled ? "Settled" : applied ? "Receipt added" : needsReview ? "One-cent difference" : "Totals balance"}
                          </span>
                        </div>
                        <ArrowRight aria-hidden="true" size={18} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : demoError ? (
              <div className="demo-receipt-retry">
                <p role="status">Receipt examples couldn’t load.</p>
                <Button size="sm" onClick={() => { void refetchDemo().catch(() => undefined); }}>Retry</Button>
              </div>
            ) : <Skeleton className="demo-receipt-skeleton" />}
          </section>
        ) : <div className="dashboard-hero-panel">
          <div className="dashboard-hero-copy">
            <span className="panel-kicker">Quick start</span>
            <h2>Turn a shared expense into a clean settlement.</h2>
            <p>Add people, assign items, include tax and tip, then share the final payback plan.</p>
          </div>
          <div className="starter-path" aria-label="Split progress">
            {starterSteps.map((step) => {
              const StepIcon = step.icon;
              return (
                <div key={step.label} className={`starter-step${step.done ? " done" : ""}`}>
                  <span className="starter-step-icon">
                    <StepIcon size={16} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{step.label}</strong>
                    <span>{step.detail}</span>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="dashboard-hero-actions">
            <Button variant="secondary" onClick={handleNewBill} disabled={creating}>
              <Plus size={18} />
              Start a split
            </Button>
          </div>
        </div>}

        {!user?.isDemo && <div className="dashboard-metrics">
          <MetricCard label="Total bills" value={stats.total} icon={Receipt} tone="info" />
          <MetricCard label="Drafts" value={stats.draft} icon={Edit3} tone="warning" />
          <MetricCard label="Active" value={stats.open} icon={Clock} tone="accent" />
          <MetricCard label="Settled" value={stats.finalized} icon={CheckCircle} tone="success" />
          <MetricCard label="People" value={stats.totalParticipants} icon={Users} />
        </div>}

        {/* Filter bar */}
        <div className="dashboard-filters">
          <div className="search-box">
            <Search size={18} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bills..."
              aria-label="Search bills"
            />
            {search && (
              <button
                className="search-clear"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                type="button"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${filter === "all" ? "active" : ""}`}
              onClick={() => setFilter("all")}
              aria-pressed={filter === "all"}
            >
              All
            </button>
            <button
              type="button"
              className={`filter-pill ${filter === "draft" ? "active" : ""}`}
              onClick={() => setFilter("draft")}
              aria-pressed={filter === "draft"}
            >
              <Edit3 size={14} />
              Drafts
            </button>
            <button
              type="button"
              className={`filter-pill ${filter === "open" ? "active" : ""}`}
              onClick={() => setFilter("open")}
              aria-pressed={filter === "open"}
            >
              <Clock size={14} />
              Active
            </button>
            <button
              type="button"
              className={`filter-pill ${filter === "finalized" ? "active" : ""}`}
              onClick={() => setFilter("finalized")}
              aria-pressed={filter === "finalized"}
            >
              <CheckCircle size={14} />
              Done
            </button>
          </div>
        </div>

        {/* Bills list */}
        {loading && !bills.length && (
          <div className="bills-grid">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="bill-card-skeleton">
                <Skeleton className="skeleton-line w-60" />
                <Skeleton className="skeleton-line w-40" />
                <Skeleton className="skeleton-line w-80" />
                <div className="skeleton-avatars">
                  {[0, 1, 2].map((j) => <Skeleton key={j} className="skeleton-avatar" />)}
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="error-box" role="alert">
            <p>{error.message}</p>
            <Button variant="secondary" onClick={() => refetch()}>Try again</Button>
          </div>
        )}

        {!error && !loading && filteredBills.length === 0 && (
          <EmptyState
            icon={emptyState.icon}
            title={emptyState.title}
            description={emptyState.description}
            action={emptyState.action}
          />
        )}

        <div className="bills-grid" aria-live="polite" aria-busy={loading}>
          {filteredBills.map((bill) => {
            const { shown, remaining } = getParticipantAvatars(bill.participants);
            const isDraft = bill.status === "DRAFT";
            const isOpen = bill.status === "OPEN";
            const myParticipant = me ? bill.participants.find((p) => p.userId === me.id) : undefined;
            const myShareCents = bill.myShareCents ?? null;
            const mySettlement = myParticipant ? bill.settlements.find((s) => s.fromParticipantId === myParticipant.id) : undefined;
            const confirmedCount = bill.participants.filter((p) => p.confirmedAt).length;
            const isMyConfirmed = !!myParticipant?.confirmedAt;
            // DRAFT goes to edit page; OPEN/FINALIZED go to summary page
            const cardHref = isDraft ? `/bill/${bill.id}` : `/bill/${bill.id}/summary`;
            
            return (
              <Link to={cardHref} key={bill.id} className={`bill-card-new${isDraft ? " draft" : ""}`}>
                <div className="bill-card-header">
                  <h3>{bill.title}</h3>
                  <span className={`bill-status ${isDraft ? "draft" : isOpen ? "open" : "done"}`}>
                    {isDraft ? (
                      <><Edit3 size={12} /> Draft</>
                    ) : isOpen ? (
                      <><Clock size={12} /> Active</>
                    ) : (
                      <><CheckCircle size={12} /> Settled</>
                    )}
                  </span>
                </div>
                
                <div className="bill-card-body">
                  <div className="bill-meta-row">
                    <span className="meta-item">
                      <Calendar size={14} />
                      {formatDate(bill.createdAt)}
                    </span>
                    <span className="meta-item currency">
                      {bill.currency}
                    </span>
                  </div>

                  {/* Personal share for open bills */}
                  {isOpen && myShareCents !== null && myShareCents > 0 && (
                    <div className="my-share-row">
                      <span className="my-share-label">Your share</span>
                      <span className="my-share-amount">{formatCurrency(mySettlement ? mySettlement.amountCents : myShareCents, bill.currency)}</span>
                    </div>
                  )}
                  
                  <div className="bill-participants-row">
                    <div className="avatar-stack">
                      {shown.map((p) => (
                        <div key={p.id} className={`mini-avatar ${p.confirmedAt ? "confirmed" : ""}`} title={`${p.displayName}${p.confirmedAt ? " ✓" : ""}`}>
                          {p.confirmedAt ? <Check size={10} /> : p.displayName.charAt(0).toUpperCase()}
                        </div>
                      ))}
                      {remaining > 0 && (
                        <div className="mini-avatar more">+{remaining}</div>
                      )}
                    </div>
                    <span className="participant-count">
                      {bill.participants.length} {bill.participants.length === 1 ? "person" : "people"}
                      {isOpen && confirmedCount > 0 && ` · ${confirmedCount} done`}
                    </span>
                  </div>
                </div>
                
                <div className="bill-card-footer">
                  {isDraft ? (
                    <span className="view-details draft-cta">
                      Continue filling in <ArrowRight size={14} />
                    </span>
                  ) : isOpen ? (
                    isMyConfirmed ? (
                      <span className="confirmed-badge">
                        <CheckCircle size={14} /> You're done
                      </span>
                    ) : myShareCents !== null && myShareCents > 0 ? (
                      <span className="view-details pending">
                        Review your share <ArrowRight size={14} />
                      </span>
                    ) : (
                      <span className="view-details">
                        View summary <ArrowRight size={14} />
                      </span>
                    )
                  ) : (
                    <span className="view-details">
                      View details <ArrowRight size={14} />
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        {!search && filter === "all" && bills.length > 0 && hasMoreBills && (
          <div className="load-more-row">
            <Button
              type="button"
              variant="secondary"
              onClick={handleLoadMoreBills}
              disabled={loadingMoreBills}
            >
              {loadingMoreBills ? "Loading..." : "Load more bills"}
            </Button>
          </div>
        )}
      </div>

      {/* Create Bill Dialog */}
      {showCreateDialog && (
        <div className="create-bill-overlay" onClick={() => !creating && closeCreateDialog()}>
          <div
            ref={createDialogRef}
            className="create-bill-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby={createDialogTitleId}
            aria-describedby={createDialogDescId}
            tabIndex={-1}
          >
            <div className="create-bill-header">
              <h2 id={createDialogTitleId}>New Bill</h2>
              <button
                type="button"
                className="ghost tiny"
                onClick={closeCreateDialog}
                aria-label="Close"
                disabled={creating}
              >
                <X size={18} />
              </button>
            </div>
            <div className="create-bill-body">
              <p id={createDialogDescId} className="sr-only">
                Create a bill with an optional group. The title can be changed later.
              </p>
              <label className="create-bill-field">
                <span>Title</span>
                <input
                  ref={titleInputRef}
                  type="text"
                  value={newBillTitle}
                  onChange={(e) => setNewBillTitle(e.target.value.slice(0, 80))}
                  placeholder="e.g. Dinner at Luigi's"
                  onKeyDown={(e) => !creating && e.key === "Enter" && handleCreateSubmit()}
                  maxLength={80}
                  disabled={creating}
                />
                {newBillTitle.length > 0 && (
                  <span className="char-count">{newBillTitle.length}/80</span>
                )}
              </label>
              <CurrencySelect
                value={newBillCurrency}
                onChange={setNewBillCurrency}
                disabled={creating}
              />
              <label className="create-bill-field">
                <span>Group <span className="field-optional">(optional)</span></span>
                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  disabled={creating}
                >
                  <option value="">No group — add people manually</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.members.length} {g.members.length === 1 ? "person" : "people"})
                    </option>
                  ))}
                </select>
              </label>
              {selectedGroupId && (
                <div className="create-bill-group-preview">
                  <Users size={14} />
                  <span>
                    {groups.find((g) => g.id === selectedGroupId)?.members.map((m) => m.displayName || m.user.name).join(", ")}
                  </span>
                </div>
              )}
            </div>
            <div className="create-bill-footer">
              <button type="button" className="ghost" onClick={closeCreateDialog} disabled={creating}>Cancel</button>
              <button type="button" className="accent" onClick={handleCreateSubmit} disabled={creating}>
                {creating ? "Creating..." : "Create Bill"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog {...dialogProps} />
    </Layout>
  );
}
