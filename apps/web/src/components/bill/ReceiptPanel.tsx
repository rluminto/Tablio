import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { ScanLine } from "lucide-react";
import { useEffect, useState } from "react";
import { maxReceiptBytes, receiptMimeTypes, type ReceiptDraft } from "@tablio/shared";
import { APPLY_RECEIPT, RECEIPT_REVIEW } from "../../graphql/receipt";
import { getAuthToken } from "../../lib/auth";
import { env } from "../../lib/env";
import Button from "../ui/Button";
import ReceiptReviewEditor from "./ReceiptReviewEditor";

interface Result {
  receiptReview: {
    mode: "DISABLED" | "SAMPLE" | "UPLOAD";
    latest: {
      id: string;
      status: "PROCESSING" | "VERIFIED" | "NEEDS_REVIEW" | "FAILED";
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
}

export default function ReceiptPanel({ billId, billUpdatedAt, currency, onBillChanged }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { data, error, refetch, startPolling, stopPolling } = useQuery<Result>(RECEIPT_REVIEW, {
    variables: { billId },
    fetchPolicy: "cache-and-network",
  });
  const [apply, { loading: applying }] = useMutation<{ applyReceipt: boolean }>(APPLY_RECEIPT);
  const review = data?.receiptReview;
  const scan = review?.latest;
  const processing = scan?.status === "PROCESSING";
  const upload = review?.mode === "UPLOAD";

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
    if (!scan) return;
    setMessage(null);
    try {
      await apply({ variables: { billId, scanId: scan.id, receipt, expectedBillUpdatedAt: billUpdatedAt } });
      setFile(null);
      refresh();
      void onBillChanged().catch(() => undefined);
    } catch (failure) {
      if (failure instanceof ApolloError && failure.graphQLErrors.some((item) => item.extensions?.code === "CONFLICT")) {
        refresh();
        void onBillChanged().catch(() => undefined);
      }
      setMessage(failure instanceof Error ? failure.message : "Couldn’t add the receipt. Try again.");
    }
  }

  if (!review && !error) return null;
  if (review?.mode === "DISABLED" && !scan) return null;
  const disabled = scanning || processing || applying;
  const showFailure = scan?.status === "FAILED" && !scanning && !message;
  return (
    <section className="receipt-panel stack" aria-label="Scan a receipt">
      <div className="receipt-actions">
        <div className="receipt-title"><ScanLine size={17} aria-hidden="true" /><h3>Scan a receipt</h3></div>
        {error && (
          <>
            <p className="hint error" role="alert">Receipt details couldn’t load.</p>
            <Button size="sm" onClick={refresh}>Retry</Button>
          </>
        )}
        {upload && (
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
        {review && review.mode !== "DISABLED" && (
          <Button size="sm" onClick={scanImage} disabled={disabled || (upload ? !file : currency !== "USD")}>
            {scanning || processing ? "Scanning…" : upload ? "Scan image" : "Scan sample receipt"}
          </Button>
        )}
      </div>
      {review?.mode === "SAMPLE" && (
        <p className="hint">{currency === "USD" ? "The demo scans a bundled receipt from Juniper Table." : "The sample receipt requires a USD bill."}</p>
      )}
      {upload && <p className="hint">JPEG, PNG, or WebP up to 2 MB. Google Gemini processes the image for extraction.</p>}
      {preview && <img className="receipt-preview" src={preview} alt="Selected receipt" />}
      {(scanning || processing) && <p className="hint" role="status">Reading items and checking totals…</p>}
      {message && <p className="hint error" role="alert">{message}</p>}
      {showFailure && <p className="hint error" role="status">
        {scan.errorCode === "TIMEOUT" ? "The scan timed out. Try again." : "This scan didn’t return readable receipt data. Try a clearer image or enter items manually."}
      </p>}
      {scan?.appliedAt && <p className="hint success" role="status">Receipt added to the bill.</p>}
      {scan?.draft && !scan.appliedAt && !scanning && (
        <ReceiptReviewEditor
          key={scan.id}
          initial={scan.draft}
          billCurrency={currency}
          modelNeedsReview={scan.modelNeedsReview}
          applying={applying}
          onApply={addReceipt}
        />
      )}
    </section>
  );
}
