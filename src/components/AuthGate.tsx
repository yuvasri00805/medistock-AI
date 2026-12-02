import React, { useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { ShieldCheck, ArrowRight, LogOut, Building2 } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { upsertPharmacyOwnerProfile } from '../services/pharmacyService';

interface AuthGateProps {
  user: User | null;
  needsProfileSetup: boolean;
  onProfileCreated: () => void;
}

export function AuthGate({ user, needsProfileSetup, onProfileCreated }: AuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pharmacyName, setPharmacyName] = useState('');
  const [ownerName, setOwnerName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [defaultSupplierName, setDefaultSupplierName] = useState('');
  const [defaultSupplierContact, setDefaultSupplierContact] = useState('');
  const [expiryAlertDays, setExpiryAlertDays] = useState(30);
  const [savingProfile, setSavingProfile] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!pharmacyName.trim() || !ownerName.trim()) {
      setError('Pharmacy name and owner name are required.');
      return;
    }
    setError(null);
    setSavingProfile(true);
    try {
      await upsertPharmacyOwnerProfile(
        user.uid,
        {
          pharmacyName,
          ownerName,
          email: user.email || '',
          phone,
          licenseNumber,
          defaultSupplierName,
          defaultSupplierContact,
          expiryAlertDays,
        },
        true
      );
      onProfileCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save pharmacy registration.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (user && needsProfileSetup) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-emerald-700">Pharmacy Onboarding</p>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">Register Your Pharmacy</h1>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>

          <form onSubmit={handleCompleteRegistration} className="mt-6 space-y-4">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Pharmacy Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={pharmacyName}
                  onChange={(e) => setPharmacyName(e.target.value)}
                  placeholder="CarePlus Community Pharmacy"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Owner / Pharmacist Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Dr. Sarah Lin"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Contact Phone
                </label>
                <input
                  type="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555-0142"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Pharmacy License No.
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="PH-904821"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Default Supplier Name
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={defaultSupplierName}
                  onChange={(e) => setDefaultSupplierName(e.target.value)}
                  placeholder="MedLine Wholesale Pharma"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Default Supplier Email / Phone
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={defaultSupplierContact}
                  onChange={(e) => setDefaultSupplierContact(e.target.value)}
                  placeholder="orders@medlinepharma.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Expiry Alert Lead Time (Days before expiry)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={expiryAlertDays}
                onChange={(e) => setExpiryAlertDays(Number(e.target.value) || 30)}
                className="w-40 px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
              >
                <Building2 className="w-4 h-4" />
                {savingProfile ? 'Saving Pharmacy...' : 'Open Pharmacy Workspace'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between py-2">
        <span className="text-xl font-bold tracking-tight text-slate-900 font-display">
          MediStock AI
        </span>
        <span className="text-xs text-slate-500">Clinical Inventory &amp; Reorder Control</span>
      </header>

      <main className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center py-12">
        <div className="lg:col-span-7 space-y-6">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight text-balance">
            Smart pharmacy stock control with zero unapproved reorders.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Scan supplier invoices and medicine packaging with AI vision, verify missing expiry dates with your barcode scanner, quarantine expired stock before dispensing, and approve low-stock supplier orders in one click.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-slate-200">
            <div>
              <p className="text-sm font-semibold text-slate-900">AI Packaging &amp; Invoice OCR</p>
              <p className="text-xs text-slate-600 mt-1">
                Extracts batch, expiry, and prices directly from invoices or prompts barcode tablet scans when expiry is absent.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Hard Expiry Blocking</p>
              <p className="text-xs text-slate-600 mt-1">
                Separates expired units from sellable inventory and blocks counter sales automatically.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Approval-Gated Orders</p>
              <p className="text-xs text-slate-600 mt-1">
                Generates reorder alerts with AI quantity forecasts and never orders without owner approval.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="w-4 h-4" />
              <span>Owner Authentication</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">Sign in to MediStock AI</h2>
            <p className="text-sm text-slate-600">
              Access your pharmacy inventory, live expiry alerts, and supplier reorder approvals.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <span>{signingIn ? 'Connecting Account...' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-xs text-slate-500 leading-relaxed">
            New pharmacy owners complete a quick clinic registration immediately after signing in.
          </p>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto py-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
        <span>MediStock AI</span>
        <span>Real-time Firestore Inventory &amp; Audit Ledger</span>
      </footer>
    </div>
  );
}
