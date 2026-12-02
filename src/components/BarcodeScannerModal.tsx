import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Barcode, Camera, Check, ImageUp, Keyboard, X } from 'lucide-react';
import type { Medicine } from '../types/pharmacy';
import { getDaysUntilExpiry, sanitizeBarcode } from '../utils/inventoryLogic';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  medicines: Medicine[];
  requireExpiryDate?: boolean;
  initialExpiryDate?: string;
  initialBatchNumber?: string;
  onClose: () => void;
  onScanComplete: (payload: {
    barcode: string;
    matchedMedicine?: Medicine;
    expiryDate?: string;
    batchNumber?: string;
  }) => void;
}

export function BarcodeScannerModal({
  isOpen,
  title = 'Barcode Scanner',
  subtitle = 'Scan using live camera, upload a barcode photo, or use a USB barcode gun.',
  medicines,
  requireExpiryDate = false,
  initialExpiryDate = '',
  initialBatchNumber = '',
  onClose,
  onScanComplete,
}: BarcodeScannerModalProps) {
  const [mode, setMode] = useState<'camera' | 'upload' | 'manual'>('camera');
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [expiryDate, setExpiryDate] = useState(initialExpiryDate);
  const [batchNumber, setBatchNumber] = useState(initialBatchNumber);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);

  useEffect(() => {
    setExpiryDate(initialExpiryDate);
    setBatchNumber(initialBatchNumber);
    setScannedBarcode('');
    setManualInput('');
    setError(null);
  }, [isOpen, initialExpiryDate, initialBatchNumber]);

  const stopCamera = () => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      controlsRef.current = null;
    }
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen || mode !== 'camera' || scannedBarcode) {
      stopCamera();
      return;
    }

    let cancelled = false;
    const reader = new BrowserMultiFormatReader();

    async function startCamera() {
      setError(null);
      if (!videoRef.current) return;
      try {
        setCameraActive(true);
        const controls = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (cancelled || !result) return;
            const code = sanitizeBarcode(result.getText());
            if (code) {
              handleDetectedBarcode(code);
            }
          }
        );
        if (cancelled) {
          controls.stop();
        } else {
          controlsRef.current = controls;
        }
      } catch (err) {
        if (!cancelled) {
          setCameraActive(false);
          setError(
            err instanceof Error
              ? `Camera unavailable (${err.message}). Switch to Upload Photo or USB/Manual Entry.`
              : 'Camera unavailable. Switch to Upload Photo or USB/Manual Entry.'
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, mode, scannedBarcode]);

  const handleDetectedBarcode = (code: string) => {
    const clean = sanitizeBarcode(code);
    if (!clean) {
      setError('Invalid barcode characters detected.');
      return;
    }
    stopCamera();
    setScannedBarcode(clean);
    setError(null);

    const match = medicines.find((m) => m.barcode.toLowerCase() === clean.toLowerCase());
    if (match) {
      if (!expiryDate) setExpiryDate(match.expiryDate);
      if (!batchNumber) setBatchNumber(match.batchNumber);
    }

    if (!requireExpiryDate) {
      onScanComplete({ barcode: clean, matchedMedicine: match });
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new BrowserMultiFormatReader();
    const url = URL.createObjectURL(file);
    try {
      const result = await reader.decodeFromImageUrl(url);
      const code = sanitizeBarcode(result.getText());
      if (!code) {
        setError('Could not read a valid barcode from that image.');
      } else {
        handleDetectedBarcode(code);
      }
    } catch {
      setError('No barcode detected in this photo. Try a sharper angle or enter the barcode manually.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeBarcode(manualInput);
    if (!clean) {
      setError('Please enter or scan a valid alphanumeric barcode.');
      return;
    }
    handleDetectedBarcode(clean);
  };

  const handleConfirmTabletScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedBarcode) {
      setError('Scan or enter the tablet barcode first.');
      return;
    }
    if (requireExpiryDate && !expiryDate) {
      setError('Please enter the tablet expiry date from the strip/pack.');
      return;
    }
    const match = medicines.find((m) => m.barcode.toLowerCase() === scannedBarcode.toLowerCase());
    onScanComplete({
      barcode: scannedBarcode,
      matchedMedicine: match,
      expiryDate: expiryDate || undefined,
      batchNumber: batchNumber.trim() || undefined,
    });
  };

  if (!isOpen) return null;

  const matchedMed = scannedBarcode
    ? medicines.find((m) => m.barcode.toLowerCase() === scannedBarcode.toLowerCase())
    : undefined;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close barcode scanner"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!scannedBarcode && (
            <>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('camera')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'camera'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Live Camera
                </button>
                <button
                  type="button"
                  onClick={() => setMode('upload')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'upload'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ImageUp className="w-3.5 h-3.5" />
                  Upload Image
                </button>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'manual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  USB / Manual
                </button>
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {error}
                </div>
              )}

              {mode === 'camera' && (
                <div className="space-y-3">
                  <div className="relative bg-slate-950 rounded-lg overflow-hidden aspect-video flex items-center justify-center">
                    <video
                      ref={videoRef}
                      className="w-full h-full object-cover"
                      muted
                      playsInline
                    />
                    <div className="pointer-events-none absolute inset-8 border-2 border-emerald-400/70 rounded-lg" />
                    {!cameraActive && (
                      <span className="absolute text-xs text-slate-300">Initializing camera...</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 text-center">
                    Point the camera at the medicine box or tablet strip barcode (EAN-13, UPC, Code 128, QR).
                  </p>
                </div>
              )}

              {mode === 'upload' && (
                <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-lg p-8 cursor-pointer hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors">
                  <ImageUp className="w-7 h-7 text-slate-500" />
                  <span className="text-sm font-medium text-slate-800">Select barcode image</span>
                  <span className="text-xs text-slate-500">PNG, JPG, or WebP</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              )}

              {mode === 'manual' && (
                <form onSubmit={handleManualSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Scan with USB Barcode Gun or Type Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={manualInput}
                        onChange={(e) => setManualInput(e.target.value)}
                        placeholder="e.g. 8901234567890"
                        className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                      >
                        Use Code
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </>
          )}

          {scannedBarcode && requireExpiryDate && (
            <form onSubmit={handleConfirmTabletScan} className="space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Barcode className="w-5 h-5 text-emerald-700" />
                  <div>
                    <p className="text-xs font-medium text-emerald-800">Tablet Barcode Verified</p>
                    <p className="text-sm font-mono font-semibold text-slate-900">{scannedBarcode}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScannedBarcode('')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                >
                  Rescan
                </button>
              </div>

              {matchedMed && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  Matched existing catalog item: <strong>{matchedMed.name}</strong> (Batch{' '}
                  <span className="font-mono">{matchedMed.batchNumber}</span>, Exp{' '}
                  <span className="font-mono">{matchedMed.expiryDate}</span>,{' '}
                  {getDaysUntilExpiry(matchedMed.expiryDate)} days left).
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tablet Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Batch / Lot Number
                  </label>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="BATCH-2026-A"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <Check className="w-4 h-4" />
                  Apply to Invoice Item
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
