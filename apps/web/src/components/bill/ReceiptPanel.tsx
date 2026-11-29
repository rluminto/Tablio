import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { ScanIcon as ScanLine } from "@phosphor-icons/react/dist/csr/Scan";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { maxReceiptBytes, receiptMimeTypes, type ReceiptDraft } from "@tablio/shared";
import { APPLY_RECEIPT, RECEIPT_REVIEW } from "../../graphql/receipt";
import { clearAuthToken, getAuthToken } from "../../lib/auth";
import { env } from "../../lib/env";
import Button from "../ui/Button";
import ReceiptReviewEditor from "./ReceiptReviewEditor";
import { useAppCapabilities } from "../../lib/useAppCapabilities";

interface Result {
  receiptReview: {
    mode: "DISABLED" | "SAMPLE" | "UPLOAD";
    latest: {
      id: string;
      status: "PROCESSING" | "VERIFIED" | "NEEDS_REVIEW" | "FAILED";
      isDemoExample: boolean;
      draft: ReceiptDraft | null;
      modelNeedsReview: boolean;
      errorCode: string | null;
      appliedAt: string | null;
    } | null;
  };
}

interface Props {
  billId: string;
  billUpdatedAt: string;
  currency: string;
  onBillChanged: () => Promise<unknown>;
  onViewSummary: () => void;
  canViewSummary: boolean;
  onReviewingChange: (reviewing: boolean) => void;
}

export default function ReceiptPanel({ billId, billUpdatedAt, currency, onBillChanged, onViewSummary, canViewSummary, onReviewingChange }: Props) {
  const { hash } = useLocation();
  const panel = useRef<HTMLElement>(null);
  const importedStatus = useRef<HTMLParagraphElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pausedReview, setPausedReview] = useState<string | null>(null);
  const { data, error, refetch, startPolling, stopPolling } = useQuery<Result>(RECEIPT_REVIEW, {
    variables: { billId },
    fetchPolicy: "cache-and-network",
  });
  const [applying, setApplying] = useState(false);
  const [addedHere, setAddedHere] = useState(false);
  const [apply] = useMutation<{ applyReceipt: boolean }>(APPLY_RECEIPT);
  const review = data?.receiptReview;
  const scan = review?.latest;
  const processing = scan?.status === "PROCESSING";
  const demoExample = scan?.isDemoExample === true;
  const showScanner = Boolean(review && review.mode !== "DISABLED" && !demoExample);
  const upload = showScanner && review?.mode === "UPLOAD";
  const { capabilities } = useAppCapabilities(!upload);
  const visible = Boolean(error || scan || showScanner);
  const hasDraft = Boolean(scan?.draft && !scan.appliedAt && !scanning);
  const reviewing = hasDraft && pausedReview !== scan?.id;

  useEffect(() => {
    onReviewingChange(reviewing);
    return () => onReviewingChange(false);
  }, [reviewing, onReviewingChange]);

  useEffect(() => {
    if (hash !== "#receipt" || !visible || !panel.current) return;
    panel.current.focus({ preventScroll: true });
    const { top } = panel.current.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight / 2) {
      panel.current.scrollIntoView({ block: "start" });
    }
  }, [hash, visible]);

  useEffect(() => {
    if (addedHere && !applying && scan?.appliedAt) importedStatus.current?.focus();
  }, [addedHere, applying, scan?.appliedAt]);

  useEffect(() => {
    if (!processing || scanning) return;
    startPolling(2_000);
    return stopPolling;
  }, [processing, scanning, startPolling, stopPolling]);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const refresh = () => { void refetch().catch(() => undefined); };

  async function scanImage() {
    setMessage(null);
    setAddedHere(false);
    const picked = upload ? file : null;
    if (upload && !picked) return;
    const token = getAuthToken();
    if (!token) {
      setMessage("Sign in again before scanning a receipt.");
      return;
    }
    setScanning(true);
    try {
      const url = new URL("/api/receipts/scan", new URL(env.apiUrl, window.location.origin));
      url.searchParams.set("billId", billId);
      if (!picked) url.searchParams.set("sample", "true");
      const response = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, ...(picked ? { "Content-Type": picked.type } : {}) },
        body: picked,
      });
      if (response.status === 401 && token === getAuthToken()) {
        clearAuthToken();
        window.location.assign("/auth");
        return;
      }
      if (!response.ok) {
        const failure: { message?: string } = await response.json().catch(() => ({}));
        setMessage(failure.message ?? "The scan couldn’t start. Try again.");
      }
      await refetch();
    } catch {
      setMessage("Couldn’t reach the receipt scanner. Check your connection and try again.");
      refresh();
    } finally {
      setScanning(false);
    }
  }

  async function addReceipt(receipt: ReceiptDraft) {
    if (!scan || applying) return;
    setMessage(null);
    setApplying(true);
    try {
      await apply({ variables: { billId, scanId: scan.id, receipt, expectedBillUpdatedAt: billUpdatedAt } });
      setAddedHere(true);
      setFile(null);
      const updated = await Promise.allSettled([refetch(), onBillChanged()]);
      if (updated.some(({ status }) => status === "rejected")) {
        setMessage("Receipt added. Refresh the bill to see the latest items.");
      }
    } catch (failure) {
      if (failure instanceof ApolloError && failure.graphQLErrors.some((item) => item.extensions?.code === "CONFLICT")) {
        refresh();
        void onBillChanged().catch(() => undefined);
      }
      setMessage(failure instanceof Error ? failure.message : "Couldn’t add the receipt. Try again.");
    } finally {
      setApplying(false);
    }
  }

  if (!visible) return null;
  const disabled = scanning || processing || applying;
  const showFailure = scan?.status === "FAILED" && !scanning && !message;
  return (
    <section className={reviewing ? "receipt-panel stack is-reviewing" : "receipt-panel stack"} id="receipt" ref={panel} tabIndex={-1} aria-labelledby="receipt-panel-title">
      <div className="receipt-actions">
        <div className="receipt-title">
          <ScanLine size={17} aria-hidden="true" />
          <h2 id="receipt-panel-title">{demoExample ? "Preloaded receipt" : reviewing ? "Review receipt" : "Scan a receipt"}</h2>
        </div>
        {error && (
          <>
            <p className="hint error" role="alert">Receipt details couldn’t load.</p>
            <Button size="sm" onClick={refresh}>Retry</Button>
          </>
        )}
        {upload && !reviewing && (
          <label className="field">
            Receipt image
            <input type="file" accept={receiptMimeTypes.join(",")} disabled={disabled} onChange={(event) => {
              const chosen = event.target.files?.[0];
              setMessage(null);
              setFile(null);
              if (!chosen) return;
              if (chosen.size > maxReceiptBytes || !receiptMimeTypes.some((mime) => mime === chosen.type)) {
                setMessage("Choose a JPEG, PNG, or WebP image under 2 MB.");
                event.target.value = "";
                return;
              }
              setFile(chosen);
            }} />
          </label>
        )}
        {showScanner && !reviewing && (
          <Button size="sm" onClick={scanImage} disabled={disabled || (upload ? !file : currency !== "USD")}>
            {scanning || processing ? "Scanning…" : upload ? "Scan image" : "Scan sample receipt"}
          </Button>
        )}
      </div>
      {showScanner && !reviewing && review?.mode === "SAMPLE" && (
        <p className="hint">{currency === "USD" ? "The demo scans a bundled receipt from Juniper Table." : "The sample receipt requires a USD bill."}</p>
      )}
      {upload && !reviewing && <p className="hint">
        JPEG, PNG, or WebP up to 2 MB. Google Gemini processes the image. Tablio saves the extracted details without keeping the original image.
        {capabilities?.stagingMode && " Use a synthetic or redacted receipt in staging."}
      </p>}
      {preview && <img className="receipt-preview" src={preview} alt="Selected receipt" />}
      {(scanning || processing) && <p className="hint" role="status">Reading items and checking totals…</p>}
      {message && <p className="hint error" role="alert">{message}</p>}
      {showFailure && <p className="hint error" role="status">
        {scan.errorCode === "TIMEOUT" ? "The scan timed out. Try again." : "This scan didn’t return readable receipt data. Try a clearer image or enter items manually."}
      </p>}
      {scan?.appliedAt && (
        <div className="receipt-actions">
          <p className="hint success" role="status" tabIndex={-1} ref={importedStatus}>Receipt added to the bill.</p>
          {demoExample && canViewSummary && <Button variant="primary" onClick={onViewSummary}>See who pays whom</Button>}
        </div>
      )}
      {hasDraft && scan?.draft && (
        <>
        <div hidden={!reviewing}>
          <ReceiptReviewEditor
          key={scan.id}
          initial={scan.draft}
          billCurrency={currency}
          modelNeedsReview={scan.modelNeedsReview}
          applying={applying}
          onApply={addReceipt}
          />
        </div>
        <Button size="sm" variant="quiet" disabled={applying} onClick={() => {
          setPausedReview(reviewing ? scan.id : null);
          panel.current?.focus();
        }}>{reviewing ? "Back to bill" : "Resume receipt review"}</Button>
        </>
      )}
    </section>
  );
}
