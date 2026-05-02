import { useMutation } from "@apollo/client";
import { Image, Loader2, UploadCloud } from "lucide-react";
import { useState } from "react";
import { CREATE_RECEIPT_UPLOAD } from "../../graphql/bill";
import { Bill } from "../../types/bill";
import Button from "../ui/Button";

export default function ReceiptUploadPanel({ bill, onDone }: { bill: Bill; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadReceipt, { loading }] = useMutation(CREATE_RECEIPT_UPLOAD);

  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

  const handleUpload = async () => {
    if (!file) {
      setError("Choose a receipt image first.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("File is too large. Maximum size is 10 MB.");
      return;
    }
    setError(null);
    setStatus("Uploading receipt...");

    try {
      const result = await uploadReceipt({
        variables: { billId: bill.id, contentType: file.type || "application/octet-stream" },
      });

      const uploadUrl = result.data?.createReceiptUpload?.uploadUrl as string | undefined;
      if (!uploadUrl) throw new Error("Could not start upload. Try again.");

      const response = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
      });

      if (!response.ok) {
        throw new Error("Upload failed. Check your connection and try again.");
      }

      setStatus("Receipt uploaded! Processing will begin shortly…");
      setFile(null);
      onDone();
    } catch (err) {
      setError(normalizeError(err));
      setStatus(null);
    }
  };

  return (
    <div className="receipt-upload-card">
      <label className="receipt-file-zone">
        <span className="receipt-file-icon">
          <UploadCloud size={22} aria-hidden="true" />
        </span>
        <span>
          <strong>{file ? file.name : "Choose a receipt image"}</strong>
          <small>{file ? `${formatBytes(file.size)} selected` : "PNG, JPG, or HEIC up to 10 MB"}</small>
        </span>
        <input
          className="receipt-file-input"
          type="file"
          accept="image/*"
          onChange={(event) => {
            const next = event.target.files?.[0] ?? null;
            setFile(next);
            setStatus(null);
            setError(null);
          }}
        />
      </label>
      <Button type="button" variant="primary" onClick={handleUpload} disabled={loading || !file}>
        {loading ? <><Loader2 size={16} className="spin" /> Uploading...</> : <><Image size={16} /> Upload receipt</>}
      </Button>
      {bill.receiptUrl && (
        <p className="hint">
          Receipt attached.
        </p>
      )}
      {status && <p className="hint success">{status}</p>}
      {error && <p className="hint error">{error}</p>}
    </div>
  );
}

function formatBytes(size: number) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizeError(err: unknown): string {
  if (!err) return "Something went wrong.";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return "Something went wrong.";
}
