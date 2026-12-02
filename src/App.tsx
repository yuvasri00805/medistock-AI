import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import { auth, testConnection } from './firebase';
import {
  fetchPharmacyOwnerProfile,
  subscribeMedicines,
  subscribeOrders,
  subscribeSales,
  subscribeStockMovements,
} from './services/pharmacyService';
import type {
  Medicine,
  MedicineInput,
  PharmacyOwner,
  ReorderRequest,
  SaleRecord,
  StockMovement,
} from './types/pharmacy';
import { AddEditMedicineModal } from './components/AddEditMedicineModal';
import { AIPackagingScannerModal } from './components/AIPackagingScannerModal';
import { AlertsView } from './components/AlertsView';
import { AuthGate } from './components/AuthGate';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { DispenseSaleModal } from './components/DispenseSaleModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { OrdersView } from './components/OrdersView';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

type TabId = 'overview' | 'inventory' | 'orders' | 'alerts' | 'reports' | 'settings';

function MediStockApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PharmacyOwner | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [orders, setOrders] = useState<ReorderRequest[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals
  const [addEditOpen, setAddEditOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [medicinePrefill, setMedicinePrefill] = useState<Partial<MedicineInput> | null>(null);

  const [dispenseOpen, setDispenseOpen] = useState(false);
  const [dispenseTarget, setDispenseTarget] = useState<Medicine | null>(null);

  const [aiScannerOpen, setAiScannerOpen] = useState(false);

  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeCallback, setBarcodeCallback] = useState<
    ((barcode: string, matched?: Medicine) => void) | null
  >(null);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setProfileLoading(true);
        try {
          const p = await fetchPharmacyOwnerProfile(firebaseUser.uid);
          setProfile(p);
        } finally {
          setProfileLoading(false);
          setAuthReady(true);
        }
      } else {
        setProfile(null);
        setMedicines([]);
        setSales([]);
        setOrders([]);
        setMovements([]);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user || !profile) return;
    const unsubMed = subscribeMedicines(user.uid, setMedicines);
    const unsubSales = subscribeSales(user.uid, setSales);
    const unsubOrders = subscribeOrders(user.uid, setOrders);
    const unsubMov = subscribeStockMovements(user.uid, setMovements);
    return () => {
      unsubMed();
      unsubSales();
      unsubOrders();
      unsubMov();
    };
  }, [user, profile]);

  const reloadProfile = async () => {
    if (!user) return;
    const p = await fetchPharmacyOwnerProfile(user.uid);
    setProfile(p);
  };

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading MediStock AI...</div>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <AuthGate
        user={user}
        needsProfileSetup={Boolean(user && !profile)}
        onProfileCreated={reloadProfile}
      />
    );
  }

  const expiryAlertDays = profile.expiryAlertDays || 30;
  const pendingApprovalCount = orders.filter((o) => o.status === 'pending_approval').length;

  const navItems: { id: TabId; label: string; Icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'inventory', label: 'Inventory', Icon: Package },
    { id: 'orders', label: 'Reorders', Icon: ShoppingCart },
    { id: 'alerts', label: 'Alerts', Icon: Bell },
    { id: 'reports', label: 'Reports', Icon: BarChart3 },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const openGeneralBarcodeScanner = () => {
    setBarcodeCallback(() => (code: string, matched?: Medicine) => {
      if (matched) {
        setEditingMedicine(null);
        setMedicinePrefill({
          name: matched.name,
          activeIngredient: matched.activeIngredient,
          category: matched.category,
          barcode: code,
          unitPrice: matched.unitPrice,
          minStockLevel: matched.minStockLevel,
          supplierName: matched.supplierName,
          supplierContact: matched.supplierContact,
          sourceType: 'barcode',
        });
      } else {
        setEditingMedicine(null);
        setMedicinePrefill({
          barcode: code,
          sourceType: 'barcode',
        });
      }
      setAddEditOpen(true);
    });
    setBarcodeModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            MediStock AI
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {id === 'orders' && pendingApprovalCount > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-emerald-300' : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {pendingApprovalCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{profile.pharmacyName}</p>
            <p className="text-slate-500 truncate">{profile.ownerName}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <span className="lg:hidden text-base font-bold text-slate-900 font-display whitespace-nowrap">
              MediStock AI
            </span>
            <span className="hidden lg:inline text-sm text-slate-500 truncate">
              {profile.pharmacyName} / {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAiScannerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Pack / Invoice Scan
          </button>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1">
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg ${
                  activeTab === id ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {label}
                </span>
                {id === 'orders' && pendingApprovalCount > 0 && (
                  <span className="text-xs font-mono">{pendingApprovalCount}</span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-red-700 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewDashboard
              ownerId={user.uid}
              medicines={medicines}
              orders={orders}
              sales={sales}
              expiryAlertDays={expiryAlertDays}
              onNavigate={setActiveTab}
              onOpenAiScanner={() => setAiScannerOpen(true)}
              onOpenBarcodeScanner={openGeneralBarcodeScanner}
              onOpenDispense={() => {
                setDispenseTarget(null);
                setDispenseOpen(true);
              }}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              medicines={medicines}
              expiryAlertDays={expiryAlertDays}
              onAddNew={() => {
                setEditingMedicine(null);
                setMedicinePrefill(null);
                setAddEditOpen(true);
              }}
              onEdit={(med) => {
                setEditingMedicine(med);
                setMedicinePrefill(null);
                setAddEditOpen(true);
              }}
              onDispense={(med) => {
                setDispenseTarget(med);
                setDispenseOpen(true);
              }}
              onOpenAiScanner={() => setAiScannerOpen(true)}
              onOpenBarcodeScanner={openGeneralBarcodeScanner}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersView
              ownerId={user.uid}
              medicines={medicines}
              orders={orders}
              sales={sales}
              expiryAlertDays={expiryAlertDays}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsView
              medicines={medicines}
              orders={orders}
              expiryAlertDays={expiryAlertDays}
              onGoToOrders={() => setActiveTab('orders')}
              onGoToInventory={() => setActiveTab('inventory')}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              medicines={medicines}
              sales={sales}
              orders={orders}
              movements={movements}
              expiryAlertDays={expiryAlertDays}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView profile={profile} onUpdated={reloadProfile} />
          )}
        </main>
      </div>

      {/* Modals */}
      <AIPackagingScannerModal
        isOpen={aiScannerOpen}
        ownerId={user.uid}
        profile={profile}
        medicines={medicines}
        sales={sales}
        onClose={() => setAiScannerOpen(false)}
        onApplySinglePackageToForm={(prefill) => {
          setAiScannerOpen(false);
          setEditingMedicine(null);
          setMedicinePrefill(prefill);
          setAddEditOpen(true);
        }}
      />

      <AddEditMedicineModal
        isOpen={addEditOpen}
        ownerId={user.uid}
        profile={profile}
        editingMedicine={editingMedicine}
        prefill={medicinePrefill}
        medicines={medicines}
        orders={orders}
        sales={sales}
        onClose={() => {
          setAddEditOpen(false);
          setEditingMedicine(null);
          setMedicinePrefill(null);
        }}
        onRequestBarcodeScan={(cb) => {
          setBarcodeCallback(() => cb);
          setBarcodeModalOpen(true);
        }}
        onRequestAiScan={() => setAiScannerOpen(true)}
      />

      <DispenseSaleModal
        isOpen={dispenseOpen}
        ownerId={user.uid}
        initialMedicine={dispenseTarget}
        medicines={medicines}
        orders={orders}
        sales={sales}
        onClose={() => {
          setDispenseOpen(false);
          setDispenseTarget(null);
        }}
        onRequestBarcodeLookup={(cb) => {
          setBarcodeCallback(() => cb);
          setBarcodeModalOpen(true);
        }}
      />

      <BarcodeScannerModal
        isOpen={barcodeModalOpen}
        medicines={medicines}
        onClose={() => {
          setBarcodeModalOpen(false);
          setBarcodeCallback(null);
        }}
        onScanComplete={({ barcode, matchedMedicine }) => {
          setBarcodeModalOpen(false);
          if (barcodeCallback) {
            barcodeCallback(barcode, matchedMedicine);
          }
          setBarcodeCallback(null);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MediStockApp />
    </ErrorBoundary>
  );
}
