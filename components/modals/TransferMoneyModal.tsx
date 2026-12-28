"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, KeyRound, Loader2, Search } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatINR } from "@/lib/utils";

interface TransferMoneyModalProps {
  open: boolean;
  onClose: () => void;
  availableBalanceMinor: number;
  onSuccess: () => void | Promise<void>;
}

export function TransferMoneyModal({
  open,
  onClose,
  availableBalanceMinor,
  onSuccess,
}: TransferMoneyModalProps) {
  const { toast } = useToast();
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [creatingPin, setCreatingPin] = useState(false);

  const [recipientId, setRecipientId] = useState("");
  const [checking, setChecking] = useState(false);
  const [verifiedRecipient, setVerifiedRecipient] = useState<{
    businessId: string;
    name: string;
    ownerType: string;
  } | null>(null);

  const [amount, setAmount] = useState(500);
  const [pin, setPin] = useState("");
  const [description, setDescription] = useState("");
  const [transferring, setTransferring] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch("/api/wallet/pin")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setHasPin(Boolean(j.data.hasPin));
      })
      .catch(() => setHasPin(false));
  }, [open]);

  async function handleCreatePin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      toast({ title: "Invalid PIN", description: "PIN must be 4 to 6 digits.", type: "error" });
      return;
    }
    if (newPin !== confirmPin) {
      toast({ title: "PIN mismatch", description: "PIN and Confirm PIN must match.", type: "error" });
      return;
    }
    setCreatingPin(true);
    try {
      const res = await fetch("/api/wallet/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: newPin }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Transaction PIN created", description: "You can now transfer money.", type: "success" });
      setHasPin(true);
      setPin(newPin);
      setNewPin("");
      setConfirmPin("");
    } finally {
      setCreatingPin(false);
    }
  }

  async function handleCheckRecipient(overrideId?: string) {
    const target = (overrideId ?? recipientId).trim();
    if (!target) return;
    setChecking(true);
    setVerifiedRecipient(null);
    try {
      const res = await fetch(`/api/wallet/transfer?recipientId=${encodeURIComponent(target)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Not found", description: json.message, type: "error" });
        return;
      }
      setRecipientId(json.data.businessId);
      setVerifiedRecipient(json.data);
    } finally {
      setChecking(false);
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!verifiedRecipient) {
      toast({ title: "Verify recipient", description: "Click Check to verify recipient ID first.", type: "error" });
      return;
    }
    setTransferring(true);
    try {
      const res = await fetch("/api/wallet/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: verifiedRecipient.businessId,
          amount,
          pin,
          description: description || "Wallet Transfer",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Transfer failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Transfer Successful", description: json.message, type: "success" });
      setRecipientId("");
      setVerifiedRecipient(null);
      setPin("");
      setDescription("");
      onClose();
      await onSuccess();
    } finally {
      setTransferring(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transfer My Money"
      subtitle={`Available Wallet Balance: ${formatINR(availableBalanceMinor, true)}`}
    >
      {hasPin === null ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
        </div>
      ) : !hasPin ? (
        <form onSubmit={handleCreatePin} className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-bold flex items-center gap-1.5">
              <KeyRound className="h-4 w-4" /> First-Time Security Setup
            </p>
            <p className="mt-0.5">
              Create a 4 to 6 digit Transaction PIN before making your first wallet transfer.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Transaction PIN (4-6 digits)</label>
            <input
              type="password"
              required
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tracking-widest"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Transaction PIN</label>
            <input
              type="password"
              required
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tracking-widest"
            />
          </div>
          <button
            type="submit"
            disabled={creatingPin}
            className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {creatingPin && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Transaction PIN
          </button>
        </form>
      ) : (
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Recipient ID (Member / Agent / Branch Admin / Branch Code)
              </label>
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleCheckRecipient("MY_BRANCH")}
                className="text-[11px] font-semibold text-[#2563EB] hover:underline disabled:opacity-60"
              >
                + My Branch Admin
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={recipientId}
                onChange={(e) => {
                  setRecipientId(e.target.value.toUpperCase());
                  setVerifiedRecipient(null);
                }}
                placeholder="MEM-100245, AGT-1001, ADM-..., or BR-001"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
              />
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleCheckRecipient()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Check
              </button>
            </div>
            {verifiedRecipient && (
              <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>{verifiedRecipient.name}</strong> ({verifiedRecipient.ownerType} •{" "}
                  {verifiedRecipient.businessId})
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction PIN</label>
              <input
                type="password"
                required
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tracking-widest"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks (Optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Monthly payment"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={transferring || !verifiedRecipient}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {transferring ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeftRight className="h-4 w-4" />}
            {transferring ? "Transferring..." : `Transfer ${formatINR(amount)}`}
          </button>
        </form>
      )}
    </Modal>
  );
}
