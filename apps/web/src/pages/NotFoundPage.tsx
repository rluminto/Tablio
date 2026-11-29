import { HouseIcon as Home } from "@phosphor-icons/react/dist/csr/House";
import { MagnifyingGlassIcon as Search } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { Link } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { useDocumentTitle } from "../lib/useDocumentTitle";

export default function NotFoundPage() {
  useDocumentTitle("Page Not Found");

  return (
    <Layout>
      <div className="not-found">
        <Search size={48} strokeWidth={1.5} />
        <h1>Page not found</h1>
        <p className="hint">The page you're looking for doesn't exist or has been moved.</p>
        <Link to="/dashboard" className="primary" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Home size={16} /> Go to Dashboard
        </Link>
      </div>
    </Layout>
  );
}
