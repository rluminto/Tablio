import { useMutation, useQuery } from "@apollo/client";
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle,
  Clock,
  Edit3,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Button from "../components/ui/Button";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import EmptyState from "../components/ui/EmptyState";
import MetricCard from "../components/ui/MetricCard";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import { CREATE_BILL } from "../graphql/bill";
import { BILLS_QUERY } from "../graphql/dashboard";
import { formatCurrency } from "../lib/currency";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { Bill } from "../types/bill";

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

export default function DashboardPage() {
  useDocumentTitle("Dashboard");
  const [filter, setFilter] = useState<"all" | "draft" | "open" | "finalized">("all");
  const [search, setSearch] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newBillTitle, setNewBillTitle] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const { addToast } = useToast();
  const { dialogProps } = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();

  const { data, loading, error, refetch } = useQuery(BILLS_QUERY, {
    fetchPolicy: "cache-and-network",
  });

  const [createBill, { loading: creating }] = useMutation<{ createBill: Bill }>(CREATE_BILL, {
    onCompleted: (result) => {
      addToast("success", "Bill created!");
      setShowCreateDialog(false);
      setNewBillTitle("");
      setSelectedGroupId("");
      navigate(`/bill/${result.createBill.id}`);
    },
    onError: (err) => addToast("error", err.message),
  });

  const handleNewBill = useCallback(() => {
    setShowCreateDialog(true);
    setNewBillTitle("");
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

  const handleCreateSubmit = () => {
    const title = newBillTitle.trim() || "Untitled Bill";
    createBill({
      variables: {
        input: {
          title,
          currency: "USD",
          roundingStrategy: "CENT",
          ...(selectedGroupId ? { groupId: selectedGroupId } : {}),
        },
      },
    });
  };

  const bills = (data?.bills ?? []) as BillSummary[];
  const groups = (data?.groups ?? []) as GroupSummary[];
  const me = data?.me;

  const filteredBills = useMemo(() => {
    return bills.filter((bill) => {
      if (filter === "draft" && bill.status !== "DRAFT") return false;
      if (filter === "open" && bill.status !== "OPEN") return false;
      if (filter === "finalized" && bill.status !== "FINALIZED") return false;
      if (search && !bill.title.toLowerCase().includes(search.toLowerCase())) return false;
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
          eyebrow="Workspace"
          title="Your bills"
          description={
            me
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

        <div className="dashboard-hero-panel">
          <div>
            <span className="panel-kicker">Quick start</span>
            <h2>Turn a receipt into a clean settlement.</h2>
            <p>Add people, assign items, include tax and tip, then share the final payback plan.</p>
          </div>
          <Button variant="secondary" onClick={handleNewBill} disabled={creating}>
            <Plus size={18} />
            Start a split
          </Button>
        </div>

        <div className="dashboard-metrics">
          <MetricCard label="Total bills" value={stats.total} icon={Receipt} tone="info" />
          <MetricCard label="Drafts" value={stats.draft} icon={Edit3} tone="warning" />
          <MetricCard label="Active" value={stats.open} icon={Clock} tone="accent" />
          <MetricCard label="Settled" value={stats.finalized} icon={CheckCircle} tone="success" />
          <MetricCard label="People" value={stats.totalParticipants} icon={Users} />
        </div>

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
              className={`filter-pill ${filter === "all" ? "active" : ""}`}
              onClick={() => setFilter("all")}
              aria-pressed={filter === "all"}
            >
              All
            </button>
            <button
              className={`filter-pill ${filter === "draft" ? "active" : ""}`}
              onClick={() => setFilter("draft")}
              aria-pressed={filter === "draft"}
            >
              <Edit3 size={14} />
              Drafts
            </button>
            <button
              className={`filter-pill ${filter === "open" ? "active" : ""}`}
              onClick={() => setFilter("open")}
              aria-pressed={filter === "open"}
            >
              <Clock size={14} />
              Active
            </button>
            <button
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
          <div className="error-box">
            <p>{error.message}</p>
            <Button variant="secondary" onClick={() => refetch()}>Try again</Button>
          </div>
        )}

        {!loading && filteredBills.length === 0 && (
          <EmptyState
            icon={Receipt}
            title={
              search 
                ? "No matching bills" 
                : filter === "draft" 
                ? "No draft bills" 
                : filter === "open" 
                ? "No open bills" 
                : filter === "finalized" 
                ? "No finalized bills" 
                : "No bills yet"
            }
            description={
              search 
                ? `No results for "${search}"` 
                : filter !== "all"
                ? "Try checking a different tab!"
                : "Create your first bill to start splitting!"
            }
            action={
              !search && filter === "all" && (
                <Button variant="primary" onClick={handleNewBill}>
                  <Sparkles size={16} />
                  Create your first bill
                </Button>
              )
            }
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
      </div>

      {/* Create Bill Dialog */}
      {showCreateDialog && (
        <div className="create-bill-overlay" onClick={() => setShowCreateDialog(false)}>
          <div className="create-bill-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="create-bill-header">
              <h2>New Bill</h2>
              <button className="ghost tiny" onClick={() => setShowCreateDialog(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="create-bill-body">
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
              <button className="ghost" onClick={() => setShowCreateDialog(false)}>Cancel</button>
              <button className="accent" onClick={handleCreateSubmit} disabled={creating}>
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
