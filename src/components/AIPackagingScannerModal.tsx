import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  FileText,
  ImageUp,
  Loader2,
  Package,
  Save,
  X,
} from 'lucide-react';
import { scanDocumentOrPackaging } from '../services/aiService';
import { addMedicineBatch } from '../services/pharmacyService';
import type {
  Medicine,
  MedicineInput,
  PharmacyOwner,
  SaleRecord,
  ScannedDocumentResult,
} from '../types/pharmacy';
import {
  getTodayIso,
  sanitizeBarcode,
  sanitizeBatch,
  validateMedicineInput,
} from '../utils/inventoryLogic';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface EditableScannedRow {
  rowId: string;
  name: string;
  activeIngredient: string;
  category: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  hasExpiryFromInvoice: boolean;
  barcodeVerified: boolean;
  barcode: string;
  quantity: number;
  minStockLevel: number;
  unitPrice: number;
  supplierName: string;
  supplierContact: string;
  saved: boolean;
  error?: string;
}

interface AIPackagingScannerModalProps {
  isOpen: boolean;
  ownerId: string;
  profile: PharmacyOwner | null;
  medicines: Medicine[];
  sales: SaleRecord[];
  onClose: () => void;
  onApplySinglePackageToForm: (prefill: Partial<MedicineInput>) => void;
}

export function AIPackagingScannerModal({
  isOpen,
  ownerId,
  profile,
  medicines,
  sales,
  onClose,
  onApplySinglePackageToForm,
}: AIPackagingScannerModalProps) {
  const [scanMode, setScanMode] = useState<'auto' | 'invoice' | 'packaging'>('auto');
  const [captureSource, setCaptureSource] = useState<'upload' | 'camera'>('upload');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScannedDocumentResult | null>(null);
  const [rows, setRows] = useState<EditableScannedRow[]>([]);
  const [savingAll, setSavingAll] = useState(false);
  const [barcodeTargetRowId, setBarcodeTargetRowId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setPreviewUrl(null);
      setScanResult(null);
      setRows([]);
      setScanError(null);
      setBarcodeTargetRowId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || captureSource !== 'camera' || scanResult) {
      stopCamera();
      return;
    }
    let active = true;
    async function initCam() {
      setScanError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        if (active) {
          setScanError(
            err instanceof Error
              ? `Camera access failed (${err.message}). Upload an image instead.`
              : 'Camera access unavailable. Upload an image instead.'
          );
        }
      }
    }
    initCam();
    return () => {
      active = false;
      stopCamera();
    };
  }, [isOpen, captureSource, scanResult]);

  const runAiExtraction = async (base64: string, mimeType: string) => {
    setScanning(true);
    setScanError(null);
    try {
      const result = await scanDocumentOrPackaging(base64, mimeType, scanMode);
      setScanResult(result);

      const defaultSupplier = result.supplierName || profile?.defaultSupplierName || 'Primary Supplier';
      const defaultContact =
        result.supplierContact || profile?.defaultSupplierContact || 'orders@supplier.com';

      if (result.documentType === 'packaging' && result.items.length === 1) {
        const item = result.items[0];
        // Build editable single-row view AND let user open straight into Add Medicine form or save here
        setRows([
          {
            rowId: 'pkg-0',
            name: item.name || '',
            activeIngredient: item.activeIngredient || '',
            category: item.category || 'Other',
            batchNumber: item.batchNumber || '',
            mfgDate: item.mfgDate || getTodayIso(),
            expiryDate: item.expiryDate || '',
            hasExpiryFromInvoice: Boolean(item.hasExpiryDate && item.expiryDate),
            barcodeVerified: Boolean(item.barcode),
            barcode: item.barcode || '',
            quantity: item.quantity ?? 10,
            minStockLevel: 10,
            unitPrice: item.unitPrice ?? 0,
            supplierName: defaultSupplier,
            supplierContact: defaultContact,
            saved: false,
          },
        ]);
      } else {
        setRows(
          result.items.map((item, idx) => ({
            rowId: `inv-${idx}`,
            name: item.name || '',
            activeIngredient: item.activeIngredient || '',
            category: item.category || 'Other',
            batchNumber: item.batchNumber || '',
            mfgDate: item.mfgDate || getTodayIso(),
            expiryDate: item.expiryDate || '',
            hasExpiryFromInvoice: Boolean(item.hasExpiryDate && item.expiryDate),
            barcodeVerified: Boolean(item.barcode),
            barcode: item.barcode || '',
            quantity: item.quantity ?? 10,
            minStockLevel: 10,
            unitPrice: item.unitPrice ?? 0,
            supplierName: defaultSupplier,
            supplierContact: defaultContact,
            saved: false,
          }))
        );
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'AI document scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setPreviewUrl(dataUrl);
      const [header, base64] = dataUrl.split(',');
      const mimeMatch = header.match(/data:(.*?);base64/);
      const mimeType = mimeMatch ? mimeMatch[1] : file.type || 'image/jpeg';
      if (base64) {
        runAiExtraction(base64, mimeType);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCameraCapture = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setPreviewUrl(dataUrl);
    stopCamera();
    const base64 = dataUrl.split(',')[1];
    if (base64) {
      runAiExtraction(base64, 'image/jpeg');
    }
  };

  const updateRow = (rowId: string, patch: Partial<EditableScannedRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, ...patch, error: undefined } : r))
    );
  };

  const handleSaveRow = async (row: EditableScannedRow): Promise<boolean> => {
    if (row.saved) return true;
    const isInvoice = scanResult?.documentType === 'invoice';
    if (!row.expiryDate) {
      updateRow(row.rowId, {
        error: 'Expiry date is missing. Scan the tablet with the Barcode Scanner before saving.',
      });
      return false;
    }

    const input: MedicineInput = {
      name: row.name,
      activeIngredient: row.activeIngredient,
      category: row.category || 'Other',
      barcode: sanitizeBarcode(row.barcode || `${row.name.slice(0, 6)}-${row.batchNumber || '01'}`),
      batchNumber: sanitizeBatch(row.batchNumber || 'BATCH-01'),
      mfgDate: row.mfgDate || getTodayIso(),
      expiryDate: row.expiryDate,
      quantity: Number(row.quantity),
      minStockLevel: Number(row.minStockLevel),
      unitPrice: Number(row.unitPrice),
      supplierName: row.supplierName,
      supplierContact: row.supplierContact,
      sourceType: isInvoice
        ? row.hasExpiryFromInvoice
          ? 'invoice_direct'
          : 'invoice_barcode_verified'
        : 'ai_packaging',
    };

    const validationError = validateMedicineInput(input, medicines);
    if (validationError) {
      updateRow(row.rowId, { error: validationError });
      return false;
    }

    try {
      await addMedicineBatch(ownerId, input, sales);
      updateRow(row.rowId, { saved: true, error: undefined });
      return true;
    } catch (err) {
      updateRow(row.rowId, {
        error: err instanceof Error ? err.message : 'Failed to save medicine batch.',
      });
      return false;
    }
  };

  const handleSaveAllReady = async () => {
    setSavingAll(true);
    for (const row of rows) {
      if (!row.saved && row.expiryDate) {
        await handleSaveRow(row);
      }
    }
    setSavingAll(false);
  };

  if (!isOpen) return null;

  const targetRow = rows.find((r) => r.rowId === barcodeTargetRowId) ?? null;
  const missingExpiryCount = rows.filter((r) => !r.expiryDate).length;
  const unsavedReadyCount = rows.filter((r) => !r.saved && Boolean(r.expiryDate)).length;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 shrink-0">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                AI Packaging &amp; Invoice Scanner
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Upload or photograph a supplier invoice or medicine pack. Invoices with expiry dates enter directly; items missing expiry prompt a tablet barcode scan.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI scanner"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {!scanResult && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'auto', label: 'Auto Detect' },
                        { id: 'invoice', label: 'Supplier Invoice' },
                        { id: 'packaging', label: 'Medicine Pack' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setScanMode(m.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          scanMode === m.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setCaptureSource('upload')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        captureSource === 'upload'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ImageUp className="w-3.5 h-3.5" />
                      Upload Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaptureSource('camera')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        captureSource === 'camera'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Live Camera
                    </button>
                  </div>
                </div>

                {scanError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                    {scanError}
                  </div>
                )}

                {scanning ? (
                  <div className="border border-slate-200 rounded-xl p-10 flex flex-col items-center justify-center gap-3 bg-slate-50">
                    <Loader2 className="w-8 h-8 text-emerald-700 animate-spin" />
                    <p className="text-sm font-semibold text-slate-900">
                      Reading packaging &amp; invoice OCR...
                    </p>
                    <p className="text-xs text-slate-600">
                      Checking medicine names, batch numbers, quantities, and expiry dates.
                    </p>
                  </div>
                ) : captureSource === 'upload' ? (
                  <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl p-10 cursor-pointer hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors">
                    <ImageUp className="w-8 h-8 text-slate-500" />
                    <span className="text-sm font-semibold text-slate-900">
                      Upload invoice or medicine package photo
                    </span>
                    <span className="text-xs text-slate-500">
                      Supports JPEG, PNG, and WebP photos
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                ) : (
                  <div className="space-y-3">
                    <div className="bg-slate-950 rounded-xl overflow-hidden aspect-video flex items-center justify-center">
                      <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={handleCameraCapture}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                      >
                        <Camera className="w-4 h-4" />
                        Capture &amp; Extract with AI
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {scanResult && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-3">
                    {scanResult.documentType === 'invoice' ? (
                      <FileText className="w-5 h-5 text-emerald-700" />
                    ) : (
                      <Package className="w-5 h-5 text-emerald-700" />
                    )}
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {scanResult.documentType === 'invoice'
                          ? `Supplier Invoice Detected${scanResult.invoiceNumber ? ` · #${scanResult.invoiceNumber}` : ''}`
                          : 'Medicine Packaging Detected'}
                      </p>
                      <p className="text-xs text-slate-600">
                        {rows.length} item{rows.length === 1 ? '' : 's'} extracted
                        {scanResult.supplierName ? ` · Supplier: ${scanResult.supplierName}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {previewUrl && (
                      <img
                        src={previewUrl}
                        alt="Scanned source"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 object-cover rounded-md border border-slate-200"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setScanResult(null);
                        setRows([]);
                        setPreviewUrl(null);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Scan Another
                    </button>
                  </div>
                </div>

                {missingExpiryCount > 0 && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-900 leading-relaxed">
                      <strong>{missingExpiryCount}</strong> item{missingExpiryCount > 1 ? 's' : ''} did not include an expiry date on the{' '}
                      {scanResult.documentType === 'invoice' ? 'invoice' : 'package'}. Click{' '}
                      <strong>Scan Tablet Barcode</strong> on any flagged item to scan the tablet strip with the barcode scanner and enter its expiry date.
                    </p>
                  </div>
                )}

                {rows.length === 0 ? (
                  <div className="p-8 text-center border border-slate-200 rounded-lg text-sm text-slate-600">
                    No medicine items could be read from this image. Try scanning again with clearer lighting.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {rows.map((row) => {
                      const needsBarcodeExpiry = !row.expiryDate;
                      return (
                        <div
                          key={row.rowId}
                          className={`border rounded-lg p-4 space-y-3 ${
                            row.saved
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : needsBarcodeExpiry
                                ? 'border-amber-300 bg-amber-50/30'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {row.saved ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4" />
                                  Saved to Inventory
                                </span>
                              ) : row.hasExpiryFromInvoice && row.expiryDate ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4" />
                                  Expiry Extracted from {scanResult.documentType === 'invoice' ? 'Invoice' : 'Package'} — Direct Entry Ready
                                </span>
                              ) : row.expiryDate && row.barcodeVerified ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4" />
                                  Tablet Barcode &amp; Expiry Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                                  <AlertTriangle className="w-4 h-4" />
                                  Expiry Date Missing — Scan Tablet with Barcode Scanner
                                </span>
                              )}
                            </div>

                            {!row.saved && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setBarcodeTargetRowId(row.rowId)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                    needsBarcodeExpiry
                                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                                      : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <Barcode className="w-3.5 h-3.5" />
                                  {needsBarcodeExpiry ? 'Scan Tablet Barcode' : 'Verify Barcode'}
                                </button>

                                {scanResult.documentType === 'packaging' && rows.length === 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onApplySinglePackageToForm({
                                        name: row.name,
                                        activeIngredient: row.activeIngredient,
                                        category: row.category,
                                        barcode: row.barcode,
                                        batchNumber: row.batchNumber,
                                        mfgDate: row.mfgDate,
                                        expiryDate: row.expiryDate,
                                        quantity: row.quantity,
                                        minStockLevel: row.minStockLevel,
                                        unitPrice: row.unitPrice,
                                        supplierName: row.supplierName,
                                        supplierContact: row.supplierContact,
                                        sourceType: 'ai_packaging',
                                      })
                                    }
                                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    Open Full Form
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={!row.expiryDate}
                                  onClick={() => handleSaveRow(row)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-40 whitespace-nowrap"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  Add to Stock
                                </button>
                              </div>
                            )}
                          </div>

                          {row.error && (
                            <p className="text-xs font-medium text-red-700">{row.error}</p>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                            <div className="lg:col-span-2">
                              <label className="block text-xs text-slate-500 mb-1">Medicine Name *</label>
                              <input
                                type="text"
                                disabled={row.saved}
                                value={row.name}
                                onChange={(e) => updateRow(row.rowId, { name: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-slate-500 mb-1">Batch No. *</label>
                              <input
                                type="text"
                                disabled={row.saved}
                                value={row.batchNumber}
                                onChange={(e) => updateRow(row.rowId, { batchNumber: e.target.value })}
                                placeholder="Required"
                                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-slate-500 mb-1">Expiry Date *</label>
                              <input
                                type="date"
                                disabled={row.saved}
                                value={row.expiryDate}
                                onChange={(e) => updateRow(row.rowId, { expiryDate: e.target.value })}
                                className={`w-full px-2.5 py-1.5 text-xs font-mono border rounded-md ${
                                  !row.expiryDate ? 'border-amber-500 bg-amber-50' : 'border-slate-300'
                                }`}
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-slate-500 mb-1">Barcode *</label>
                              <input
                                type="text"
                                disabled={row.saved}
                                value={row.barcode}
                                onChange={(e) => updateRow(row.rowId, { barcode: e.target.value })}
                                placeholder="Scan or enter"
                                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-xs text-slate-500 mb-1">Qty</label>
                                <input
                                  type="number"
                                  min={0}
                                  disabled={row.saved}
                                  value={row.quantity}
                                  onChange={(e) =>
                                    updateRow(row.rowId, { quantity: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-500 mb-1">Price</label>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  disabled={row.saved}
                                  value={row.unitPrice}
                                  onChange={(e) =>
                                    updateRow(row.rowId, { unitPrice: Number(e.target.value) || 0 })
                                  }
                                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {scanResult && rows.length > 0 && (
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-600">
                {unsavedReadyCount} item{unsavedReadyCount === 1 ? '' : 's'} ready to save
                {missingExpiryCount > 0 ? ` · ${missingExpiryCount} awaiting tablet barcode/expiry` : ''}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
                >
                  Done
                </button>
                {unsavedReadyCount > 0 && (
                  <button
                    type="button"
                    disabled={savingAll}
                    onClick={handleSaveAllReady}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingAll ? 'Saving...' : `Save All Ready (${unsavedReadyCount})`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <BarcodeScannerModal
        isOpen={Boolean(barcodeTargetRowId)}
        title={`Scan Tablet Barcode${targetRow ? ` · ${targetRow.name}` : ''}`}
        subtitle="Expiry date was not found on the invoice. Scan the tablet strip barcode and confirm its expiry date."
        medicines={medicines}
        requireExpiryDate
        initialExpiryDate={targetRow?.expiryDate || ''}
        initialBatchNumber={targetRow?.batchNumber || ''}
        onClose={() => setBarcodeTargetRowId(null)}
        onScanComplete={({ barcode, matchedMedicine, expiryDate, batchNumber }) => {
          if (!barcodeTargetRowId) return;
          updateRow(barcodeTargetRowId, {
            barcode,
            barcodeVerified: true,
            expiryDate: expiryDate || matchedMedicine?.expiryDate || targetRow?.expiryDate || '',
            batchNumber: batchNumber || matchedMedicine?.batchNumber || targetRow?.batchNumber || '',
            name: targetRow?.name || matchedMedicine?.name || '',
          });
          setBarcodeTargetRowId(null);
        }}
      />
    </>
  );
}
