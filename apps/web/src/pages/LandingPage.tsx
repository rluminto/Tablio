import { ArrowRightIcon } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { Link } from "react-router-dom";
import sharedTable from "../assets/shared-table.webp";
import Layout from "../components/layout/Layout";
import Button from "../components/ui/Button";
import { formatCurrency } from "../lib/currency";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { useStartDemo } from "../lib/useStartDemo";
import { useAppCapabilities } from "../lib/useAppCapabilities";

// Matches the Dinner at Juniper bill in the demo workspace.
const exampleItems = [
  { name: "Margherita pizza", quantity: 2, amount: 3600 },
  { name: "Roasted spring vegetables", quantity: 1, amount: 1400 },
  { name: "Sparkling lemonade", quantity: 2, amount: 1200 },
];
const exampleCharges = [{ name: "Tax", amount: 525 }, { name: "Tip", amount: 1200 }];
const exampleTotal = [...exampleItems, ...exampleCharges].reduce((total, row) => total + row.amount, 0);

export default function LandingPage() {
  useDocumentTitle("Tablio");
  const demo = useStartDemo();
  const { capabilities, loading } = useAppCapabilities();

  return (
    <Layout minimal>
      <div className="landing">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-copy">
            <h1 id="landing-title">Split bills.<br />Stay for dessert.</h1>
            <p>Split shared expenses by item, include tax and tip, and see exactly who owes whom.</p>
            {capabilities?.demoEnabled ? <Button variant="primary" size="lg" className="landing-cta" onClick={demo.openDemo}
              disabled={demo.loading} aria-describedby={demo.error ? "landing-demo-error" : undefined}>
              {demo.loading ? "Opening demo…" : "Try the demo"}
              <ArrowRightIcon size={18} aria-hidden="true" />
            </Button> : !loading && <Link className="ui-button ui-button-primary ui-button-lg landing-cta" to="/auth">
              Sign in <ArrowRightIcon size={18} aria-hidden="true" />
            </Link>}
            {demo.error && <p id="landing-demo-error" className="field-error" role="alert">{demo.error}</p>}
          </div>

          <figure className="landing-receipt" aria-labelledby="sample-receipt-title">
            <figcaption>
              <h2 id="sample-receipt-title">Dinner at Juniper</h2>
              <p>Sample bill · 3 people</p>
            </figcaption>
            <dl className="receipt-preview-lines">
              {exampleItems.map(({ name, quantity, amount }) => (
                <div key={name} className="receipt-preview-item">
                  <dt><span className="receipt-quantity">{quantity}×</span>{name}</dt>
                  <dd>{formatCurrency(amount, "USD")}</dd>
                </div>
              ))}
            </dl>
            <dl className="receipt-preview-charges">
              {exampleCharges.map(({ name, amount }) => (
                <div key={name}><dt>{name}</dt><dd>{formatCurrency(amount, "USD")}</dd></div>
              ))}
              <div className="receipt-preview-total"><dt>Total</dt><dd>{formatCurrency(exampleTotal, "USD")}</dd></div>
            </dl>
          </figure>

          <div className="landing-photograph">
            <img src={sharedTable} alt="Pizza, spring vegetables, and lemonade on a shared dinner table"
              width="1122" height="1402" />
          </div>
        </section>
      </div>
    </Layout>
  );
}
