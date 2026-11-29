import { useMutation, useQuery } from "@apollo/client";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRightIcon as ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { CheckCircleIcon as CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { ClockIcon as Clock } from "@phosphor-icons/react/dist/csr/Clock";
import { WarningCircleIcon as CircleAlert } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { PencilSimpleIcon as Edit3 } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { ReceiptIcon as Receipt } from "@phosphor-icons/react/dist/csr/Receipt";
import { MagnifyingGlassIcon as Search } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { XIcon as X } from "@phosphor-icons/react/dist/csr/X";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Button from "../components/ui/Button";
import BillStatus from "../components/ui/BillStatus";
import CurrencySelect from "../components/ui/CurrencySelect";
import EmptyState from "../components/ui/EmptyState";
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

type StatusFilter = "all" | "draft" | "open" | "finalized";

interface BillSummary {
  id: string;
  title: string;
  currency: string;
  status: "DRAFT" | "OPEN" | "FINALIZED";
  createdAt: string;
  groupId?: string | null;
  totalCents: number;
}

interface GroupSummary {
  id: string;
  name: string;
  memberCount: number;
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
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [querySearch, setQuerySearch] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [page, setPage] = useState(0);
  const [params, setParams] = useSearchParams();
  const groupId = params.get("group") || undefined;
  const status = filter === "all" ? undefined : { draft: "DRAFT", open: "OPEN", finalized: "FINALIZED" }[filter];

  useEffect(() => {
    const normalized = search.trim();
    if (normalized === querySearch) return;
    const timer = window.setTimeout(() => {
      setQuerySearch(normalized);
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [querySearch, search]);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newBillTitle, setNewBillTitle] = useState("");
  const [newBillCurrency, setNewBillCurrency] = useState(DEFAULT_CURRENCY);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const newBillButtonRef = useRef<HTMLButtonElement>(null);
  const createDialogTriggerRef = useRef<HTMLElement | null>(null);
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { data: demo, loading: loadingDemo, error: demoError, refetch: refetchDemo } = useQuery<{
    demoReceiptExamples: DemoReceiptExample[];
  }>(DEMO_RECEIPT_EXAMPLES, { skip: !user?.isDemo, fetchPolicy: "cache-and-network" });
  const demoReceipts = demo?.demoReceiptExamples ?? [];

  const { data, loading, error, refetch } = useQuery(BILLS_QUERY, {
    variables: {
      limit: BILLS_PAGE_SIZE + 1,
      offset: page * BILLS_PAGE_SIZE,
      ...(querySearch && { search: querySearch }),
      ...(status && { status }),
      ...(groupId && { groupId }),
      ...(oldestFirst && { oldestFirst }),
    },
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
    onError: (err) => setCreateError(err.message),
  });

  const handleNewBill = useCallback((group = "") => {
    createDialogTriggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShowCreateDialog(true);
    setNewBillTitle("");
    setNewBillCurrency(DEFAULT_CURRENCY);
    setSelectedGroupId(group);
    setCreateError(null);
  }, []);

  useEffect(() => {
    const openCreateBill = () => handleNewBill();
    window.addEventListener("tablio:new-bill", openCreateBill);

    const routeState = location.state as { openCreateBill?: boolean; groupId?: string } | null;
    if (routeState?.openCreateBill) {
      handleNewBill(routeState.groupId);
      navigate(location.pathname + location.search, { replace: true });
    }

    return () => window.removeEventListener("tablio:new-bill", openCreateBill);
  }, [handleNewBill, location.pathname, location.search, location.state, navigate]);

  const handleCreateSubmit = () => {
    if (creating) return;
    setCreateError(null);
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
  const groupNames = new Map(groups.map((group) => [group.id, group.name]));
  const filteredBills = bills.slice(0, BILLS_PAGE_SIZE);
  const groupName = groupId ? groupNames.get(groupId) : undefined;

  const emptyState = useMemo(() => {
    const normalizedSearch = search.trim();

    if (normalizedSearch || groupId) {
      return {
        icon: Search,
        title: "No bills match your search",
        description: groupId && !normalizedSearch ? "Try another group or show all bills." : "Try a different title.",
        action: (
          <Button variant="secondary" onClick={() => { setSearch(""); setPage(0); if (groupId) setParams({}); }}>
            <X size={16} />
            Clear filters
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

            <Button variant="secondary" onClick={() => { setFilter("all"); setPage(0); }}>
              Show all bills
            </Button>
        ),
      };
    }

    return {
      icon: Receipt,
      title: "Your first split starts here",
      description: "Create a bill, add the people at the table, then assign items and settle up cleanly.",
      action: (
        <Button variant="primary" onClick={() => handleNewBill(groupId)}>
          <Plus size={16} />
          Create your first bill
        </Button>
      ),
    };
  }, [filter, groupId, handleNewBill, search, setParams]);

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

  return (
    <Layout>
      <div className="dashboard">
        <PageHeader
          title="Your bills"
          description={user?.isDemo ? "Your private demo workspace." : undefined}
          actions={
            <Button ref={newBillButtonRef} variant="primary" size="lg" onClick={() => handleNewBill(groupId)} disabled={creating}>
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
        ) : null}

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
          <select aria-label="Bill status" value={filter} onChange={(event) => {
            setPage(0);
            setFilter(event.target.value as StatusFilter);
          }}>
            <option value="all">All statuses</option>
            <option value="draft">Drafts</option>
            <option value="open">Active</option>
            <option value="finalized">Settled</option>
          </select>
          <select aria-label="Group" value={groupId ?? ""} onChange={(event) => {
            setPage(0);
            setParams(event.target.value ? { group: event.target.value } : {});
          }}>
            <option value="">All groups</option>
            {groupId && !groupName && <option value={groupId}>Selected group</option>}
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
          <select aria-label="Sort by" value={oldestFirst ? "oldest" : "newest"} onChange={(event) => {
            setPage(0);
            setOldestFirst(event.target.value === "oldest");
          }}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>

        {/* Bills list */}
        {loading && !bills.length && (
          <div className="bill-ledger" role="status" aria-label="Loading bills">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="bill-ledger-row bill-ledger-skeleton">
                {[0, 1, 2, 3].map((column) => <Skeleton key={column} className="skeleton-line" />)}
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

        {filteredBills.length > 0 && (
          <div className="bill-ledger" aria-live="polite" aria-busy={loading}>
            <div className="bill-ledger-row bill-ledger-head" aria-hidden="true">
              <span>Bill</span><span>Group</span><span>Status</span><span>Created</span><span className="bill-ledger-amount">Total</span><span />
            </div>
            <ul className="bill-ledger-list">
              {filteredBills.map((bill) => {
                const isDraft = bill.status === "DRAFT";

                return (
                  <li key={bill.id}>
                    <Link to={isDraft ? "/bill/" + bill.id : "/bill/" + bill.id + "/summary"} className="bill-ledger-row">
                      <span className="bill-ledger-name">
                        <strong>{bill.title}</strong>
                      </span>
                      <span className="bill-ledger-group">{(bill.groupId && groupNames.get(bill.groupId)) ?? "—"}</span>
                      <BillStatus status={bill.status} />
                      <time className="bill-ledger-date" dateTime={bill.createdAt}>{formatDate(bill.createdAt)}</time>
                      <span className="bill-ledger-amount amount">{formatCurrency(bill.totalCents, bill.currency)}</span>
                      <ArrowRight size={16} className="bill-ledger-arrow" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {(page > 0 || bills.length > BILLS_PAGE_SIZE) && (
          <nav className="list-pagination" aria-label="Bills pages">
            <Button onClick={() => { setPage(page - 1); window.scrollTo(0, 0); }} disabled={page === 0 || loading}>Previous</Button>
            <span aria-live="polite">Page {page + 1}</span>
            <Button onClick={() => { setPage(page + 1); window.scrollTo(0, 0); }} disabled={bills.length <= BILLS_PAGE_SIZE || loading}>Next</Button>
          </nav>
        )}
      </div>

      <Dialog.Root open={showCreateDialog} onOpenChange={(open) => {
        if (!creating) setShowCreateDialog(open);
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="create-bill-overlay" />
          <Dialog.Content
            className="create-bill-dialog"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              titleInputRef.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const trigger = createDialogTriggerRef.current;
              (trigger && trigger.isConnected && trigger !== document.body ? trigger : newBillButtonRef.current)?.focus();
            }}
          >
            <form onSubmit={(event) => { event.preventDefault(); handleCreateSubmit(); }}>
              <div className="create-bill-header">
                <Dialog.Title>New Bill</Dialog.Title>
                <Dialog.Close
                  type="button"
                  className="ghost tiny"
                  aria-label="Close"
                  disabled={creating}
                >
                  <X size={18} aria-hidden="true" />
                </Dialog.Close>
              </div>
              <div className="create-bill-body">
                <Dialog.Description className="hint">
                  Create a bill with an optional group. The title can be changed later.
                </Dialog.Description>
                <label className="create-bill-field">
                  <span>Title</span>
                  <input
                    ref={titleInputRef}
                    type="text"
                    value={newBillTitle}
                    onChange={(e) => setNewBillTitle(e.target.value.slice(0, 80))}
                    placeholder="e.g. Dinner at Luigi's"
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
                        {g.name} ({g.memberCount} {g.memberCount === 1 ? "person" : "people"})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {createError && <p className="field-error create-bill-error" role="alert">{createError}</p>}
              <div className="create-bill-footer">
                <Dialog.Close className="ghost" disabled={creating}>Cancel</Dialog.Close>
                <button type="submit" className="accent" disabled={creating}>
                  {creating ? "Creating..." : "Create Bill"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Layout>
  );
}
