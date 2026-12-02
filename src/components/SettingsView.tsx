import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { upsertPharmacyOwnerProfile } from '../services/pharmacyService';
import type { PharmacyOwner } from '../types/pharmacy';

interface SettingsViewProps {
  profile: PharmacyOwner;
  onUpdated: () => void;
}

export function SettingsView({ profile, onUpdated }: SettingsViewProps) {
  const [pharmacyName, setPharmacyName] = useState(profile.pharmacyName);
  const [ownerName, setOwnerName] = useState(profile.ownerName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [licenseNumber, setLicenseNumber] = useState(profile.licenseNumber ?? '');
  const [defaultSupplierName, setDefaultSupplierName] = useState(profile.defaultSupplierName ?? '');
  const [defaultSupplierContact, setDefaultSupplierContact] = useState(
    profile.defaultSupplierContact ?? ''
  );
  const [expiryAlertDays, setExpiryAlertDays] = useState(profile.expiryAlertDays);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await upsertPharmacyOwnerProfile(
        profile.uid,
        {
          pharmacyName,
          ownerName,
          email: profile.email,
          phone,
          licenseNumber,
          defaultSupplierName,
          defaultSupplierContact,
          expiryAlertDays,
        },
        false
      );
      setSavedMsg('Pharmacy settings saved.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pharmacy Settings</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage pharmacy identity, expiry alert lead times, and default supplier contact details.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy Name *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={pharmacyName}
              onChange={(e) => setPharmacyName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name *</label>
            <input
              type="text"
              required
              maxLength={100}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">License No.</label>
            <input
              type="text"
              maxLength={64}
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Supplier Name
            </label>
            <input
              type="text"
              maxLength={120}
              value={defaultSupplierName}
              onChange={(e) => setDefaultSupplierName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Supplier Contact
            </label>
            <input
              type="text"
              maxLength={160}
              value={defaultSupplierContact}
              onChange={(e) => setDefaultSupplierContact(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Advance Expiry Alert Window (Days)
          </label>
          <input
            type="number"
            min={1}
            max={365}
            value={expiryAlertDays}
            onChange={(e) => setExpiryAlertDays(Number(e.target.value) || 30)}
            className="w-36 px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="pt-3 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
