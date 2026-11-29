import { useMutation, useQuery } from "@apollo/client";
import {
  ArrowRight,
  DollarSign,
  Receipt,
  Users,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import CurrencySelect from "../components/ui/CurrencySelect";
import { useToast } from "../components/ui/Toast";
import { CREATE_BILL, HEALTH_QUERY } from "../graphql/bill";
import { useAuth } from "../lib/auth-context";
import { DEFAULT_CURRENCY } from "../lib/currency";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { Bill } from "../types/bill";

export default function LandingPage() {
  useDocumentTitle("Tablio");
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { isAuthenticated } = useAuth();

  const { data: healthData } = useQuery(HEALTH_QUERY, {
    fetchPolicy: "cache-first",
  });

  const [createBill, { loading: createLoading }] = useMutation<{ createBill: Bill }>(CREATE_BILL, {
    onCompleted: (result) => {
      addToast("success", `Bill created! Let's add people.`);
      navigate(`/bill/${result.createBill.id}`);
    },
    onError: (err) => addToast("error", err.message),
  });

  const handleCreate = () => {
    if (!isAuthenticated) {
      addToast("info", "Sign in to save and split your bill.");
      navigate("/auth");
      return;
    }

    const billTitle = title.trim() || "Untitled Bill";
    createBill({
      variables: {
        input: {
          title: billTitle,
          currency,
          roundingStrategy: "CENT",
        },
      },
    });
  };

  const isOnline = healthData?.health?.ok;

  return (
    <Layout minimal>
      <div className="landing">
        {/* Hero */}
        <section className="landing-hero">
          <h1 className="hero-title">
            Split bills,<br /><span className="accent">not friendships.</span>
          </h1>
          <p className="hero-subtitle">
            Add items, assign shares, and settle up — everyone sees exactly what they owe.
          </p>

          <div className="quick-create">
            <div className="quick-create-input">
              <Receipt size={20} className="input-icon" />
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What are you splitting?"
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                aria-label="Bill title"
              />
            </div>
            <button
              type="button"
              className="quick-create-btn"
              onClick={handleCreate}
              disabled={createLoading}
            >
              {createLoading ? "Creating..." : (<>Get started <ArrowRight size={18} /></>)}
            </button>
            <div className="quick-create-options">
              <CurrencySelect
                value={currency}
                onChange={setCurrency}
                compact
                ariaLabel="Bill currency"
              />
            </div>
          </div>

          <p className="hero-hint">
            Already have bills? <Link to="/dashboard">Go to dashboard</Link>
          </p>
        </section>

        {/* Features */}
        <section className="features-section">
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon"><Receipt size={22} /></div>
              <h3>Fast bill setup</h3>
              <p>Name the bill, add people, and enter items in a clean guided flow.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><Zap size={22} /></div>
              <h3>Smart adjustments</h3>
              <p>Tax, tip, and discounts split proportionally.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><Users size={22} /></div>
              <h3>Custom splits</h3>
              <p>Equal shares or weighted — you decide who had what.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><DollarSign size={22} /></div>
              <h3>Multi-currency</h3>
              <p>Choose USD, EUR, GBP, CAD, AUD, or JPY before you start.</p>
            </div>
          </div>
        </section>

        {/* Status */}
        <div className="landing-status">
          <span className={`status-dot ${isOnline ? "online" : ""}`} />
          <span>{isOnline ? "Online" : "Connecting..."}</span>
        </div>
      </div>
    </Layout>
  );
}
