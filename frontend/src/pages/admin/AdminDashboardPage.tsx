import { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Package, Inbox, Globe, FolderTree,
  Plus, Edit3, Trash2, Copy, ToggleLeft, ToggleRight,
  Search, X, Save, AlertCircle,
  DollarSign, Gem, Scissors, ArrowRight, ArrowUpRight, CheckCircle, ChevronRight,
  ChevronUp, ChevronDown, ListChecks, Mail, MessageCircle, RefreshCw, MapPin, Phone,
  Shield, Truck, FlaskConical, Settings, Eye, Upload, Sparkles,
  BarChart3, Users, Star, CreditCard, Menu, RotateCcw, ExternalLink, Send,
} from 'lucide-react';
import { useJewelryStore, STAGE_ORDER, STAGE_LABELS, calculatePriceUSDWithRates } from '../../store/useJewelryStore';
import { adminApi, type CustomOrderRequest, type CustomOrderStatus } from '../../services/api';
import { getPrimaryProductImage, getProductGalleryUrls, inspectImageUrl, resolveImageUrl } from '../../utils/productImages';
import type {
  Category,
  Order,
  ReturnRequest,
  ReturnStatus,
  AdminCategoryInput,
  JewelryProduct,
  ProductOption,
  ProductOptionInputType,
  MetalPurity,
  MetalColor,
  StoneType,
  StoneCut,
  SettingStyle,
  JewelryStyle,
  OrderStage,
  PricingRates,
} from '../../types/jewelry';

// ── Design Tokens ─────────────────────────────────────────────
const ADMIN_BG = '#0D0C0B';
const ADMIN_SURFACE = '#141413';
const ADMIN_PANEL = '#1C1B19';
const ADMIN_BORDER = 'rgba(197,168,128,0.12)';
const ADMIN_CHAMPAGNE = '#C5A880';
const ADMIN_STONE = '#8A867E';
const ADMIN_SUCCESS = '#2D8A5A';
const ADMIN_DANGER = '#CC2244';

// ── Sidebar nav items ─────────────────────────────────────────
type AdminTab = 'overview' | 'categories' | 'catalog' | 'pricing' | 'orders' | 'returns' | 'custom-orders' | 'cms';

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={15} /> },
  { id: 'categories', label: 'Categories', icon: <FolderTree size={15} /> },
  { id: 'catalog', label: 'Products', icon: <Package size={15} /> },
  { id: 'orders', label: 'Orders', icon: <Inbox size={15} /> },
  { id: 'returns', label: 'Returns', icon: <RotateCcw size={15} /> },
  { id: 'custom-orders', label: 'Custom Orders', icon: <Sparkles size={15} /> },
  { id: 'cms', label: 'Storefront', icon: <Globe size={15} /> },
];

// ── Lookup maps ───────────────────────────────────────────────
const METAL_OPTIONS: { value: MetalPurity; label: string }[] = [
  { value: '9K', label: '9K Yellow Gold' },
  { value: '14K', label: '14K Gold' },
  { value: '18K', label: '18K Gold' },
  { value: 'PT950', label: 'Platinum 950' },
];
const METAL_COLOR_OPTIONS: { value: MetalColor; label: string }[] = [
  { value: 'YG', label: 'Yellow Gold' },
  { value: 'WG', label: 'White Gold' },
  { value: 'RG', label: 'Rose Gold' },
  { value: 'PT', label: 'Platinum' },
];
const STONE_OPTIONS: { value: StoneType; label: string }[] = [
  { value: 'WLD', label: 'White Lab Diamond' },
  { value: 'NTD', label: 'Natural Diamond' },
  { value: 'SAP', label: 'Ceylon Sapphire' },
  { value: 'EMR', label: 'Zambian Emerald' },
  { value: 'RBY', label: 'Ruby' },
  { value: 'AQM', label: 'Aquamarine' },
  { value: 'MRG', label: 'Morganite' },
  { value: 'OPA', label: 'Opal' },
];
const CUT_OPTIONS: { value: StoneCut; label: string }[] = [
  { value: 'RND', label: 'Round Brilliant' },
  { value: 'OV', label: 'Oval' },
  { value: 'EMC', label: 'Emerald Cut' },
  { value: 'PR', label: 'Pear' },
  { value: 'HT', label: 'Heart' },
  { value: 'MQ', label: 'Marquise' },
  { value: 'CU', label: 'Cushion' },
  { value: 'AS', label: 'Asscher' },
];
const SETTING_OPTIONS: { value: SettingStyle; label: string }[] = [
  { value: 'CLW', label: 'Claw / Prong' },
  { value: 'BEZ', label: 'Bezel' },
  { value: 'COL', label: 'Collet' },
  { value: 'PAV', label: 'Pavé' },
  { value: 'CHN', label: 'Channel' },
  { value: 'BAR', label: 'Bar' },
];
const STYLE_OPTIONS: { value: JewelryStyle; label: string }[] = [
  { value: '5S', label: '5-Stone' },
  { value: 'SL', label: 'Solitaire' },
  { value: 'ET', label: 'Eternity' },
  { value: 'SG', label: 'Signet' },
  { value: 'LT', label: 'Letter / Medallion' },
  { value: 'MD', label: 'Modern' },
  { value: 'ST', label: 'Stud' },
  { value: 'DR', label: 'Drop' },
  { value: 'HG', label: 'Huggie' },
  { value: 'TN', label: 'Tennis' },
  { value: 'STD', label: 'Standard' },
];

// ─────────────────────────────────────────────────────────────
// Shared admin input styles
// ─────────────────────────────────────────────────────────────
const inputStyle: React.CSSProperties = {
  backgroundColor: 'rgba(255,255,255,0.04)',
  border: `1px solid ${ADMIN_BORDER}`,
  borderRadius: 2,
  color: '#F3F1EC',
  fontFamily: 'var(--font-mono)',
  fontSize: '0.78rem',
  padding: '8px 12px',
  width: '100%',
  outline: 'none',
};
const selectStyle: React.CSSProperties = {
  ...inputStyle,
  backgroundColor: '#1C1B19',
};
const labelStyle: React.CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '0.6rem',
  letterSpacing: '0.15em',
  textTransform: 'uppercase',
  color: ADMIN_STONE,
  display: 'block',
  marginBottom: 6,
};
const btnPrimaryStyle: React.CSSProperties = {
  backgroundColor: ADMIN_CHAMPAGNE,
  color: ADMIN_BG,
  border: 'none',
  padding: '8px 20px',
  fontFamily: 'var(--font-mono)',
  fontSize: '0.65rem',
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
};
const btnSecondaryStyle: React.CSSProperties = {
  backgroundColor: 'transparent',
  color: ADMIN_STONE,
  border: `1px solid ${ADMIN_BORDER}`,
  padding: '8px 16px',
  fontFamily: 'var(--font-mono)',
  fontSize: '0.65rem',
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
};

function extractErrorMsg(err: any, fallback: string): string {
  const errObj = err?.response?.data?.error;
  const baseMsg =
    errObj?.message ||
    err?.response?.data?.reason ||
    err?.response?.data?.message ||
    err?.message ||
    fallback;
  const details = errObj?.details;

  if (details && typeof details === 'object') {
    const parts: string[] = [];
    if (Array.isArray(details.formErrors)) {
      details.formErrors.forEach((m: unknown) => {
        if (typeof m === 'string' && m.trim()) parts.push(m.trim());
      });
    }
    if (details.fieldErrors && typeof details.fieldErrors === 'object') {
      Object.entries(details.fieldErrors).forEach(([field, msgs]) => {
        if (Array.isArray(msgs) && msgs.length > 0) {
          parts.push(`${field}: ${msgs.filter(Boolean).join(', ')}`);
        }
      });
    }
    if (parts.length > 0) {
      return `${baseMsg} (${parts.join(' · ')})`;
    }
  }

  return baseMsg;
}

async function dataUrlToFile(dataUrl: string, index: number): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const mime = blob.type || 'image/png';
  const ext = mime.includes('jpeg') ? 'jpg' : mime.split('/')[1] || 'png';
  return new File([blob], `product-image-${Date.now()}-${index}.${ext}`, { type: mime });
}

// ─────────────────────────────────────────────────────────────
// Main Admin Dashboard
// ─────────────────────────────────────────────────────────────
export default function AdminDashboardPage() {
  const { token, expireSession, adminSetCategories, adminSetCatalog } = useJewelryStore();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [customOrders, setCustomOrders] = useState<CustomOrderRequest[]>([]);
  const [customOrdersLoading, setCustomOrdersLoading] = useState(false);
  const [returnsList, setReturnsList] = useState<ReturnRequest[]>([]);
  const [returnsLoading, setReturnsLoading] = useState(false);

  const loadReturns = async () => {
    setReturnsLoading(true);
    try {
      const list = await adminApi.getReturns();
      setReturnsList(Array.isArray(list) ? list : []);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        expireSession(true);
        return;
      }
      setSyncError(extractErrorMsg(err, 'Could not load return requests from server.'));
    } finally {
      setReturnsLoading(false);
    }
  };

  const loadAdminOrders = async () => {
    setOrdersLoading(true);
    try {
      const list = await adminApi.getOrders();
      setAdminOrders(Array.isArray(list) ? list : []);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        expireSession(true);
        return;
      }
      setSyncError(extractErrorMsg(err, 'Could not load orders from server.'));
    } finally {
      setOrdersLoading(false);
    }
  };

  const loadCustomOrders = async () => {
    setCustomOrdersLoading(true);
    try {
      const list = await adminApi.getCustomOrders();
      setCustomOrders(Array.isArray(list) ? list : []);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        expireSession(true);
        return;
      }
      setSyncError(extractErrorMsg(err, 'Could not load custom orders from server.'));
    } finally {
      setCustomOrdersLoading(false);
    }
  };

  // Read ?tab= from URL on mount and sync live admin data from backend
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as AdminTab | null;
    if (tab && NAV_ITEMS.some((n) => n.id === tab)) setActiveTab(tab);
  }, []);

  useEffect(() => {
    if (!token) return;
    let mounted = true;
    setSyncError(null);
    Promise.all([
      adminApi.getCategories(),
      adminApi.getProducts(),
      adminApi.getOrders(),
      adminApi.getCustomOrders().catch(() => [] as CustomOrderRequest[]),
      adminApi.getReturns().catch(() => [] as ReturnRequest[]),
    ])
      .then(([cats, prods, ords, customOrds, rets]) => {
        if (!mounted) return;
        if (Array.isArray(cats)) adminSetCategories(cats);
        if (Array.isArray(prods)) adminSetCatalog(prods);
        if (Array.isArray(ords)) setAdminOrders(ords);
        if (Array.isArray(customOrds)) setCustomOrders(customOrds);
        if (Array.isArray(rets)) setReturnsList(rets);
      })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401) {
          expireSession(true);
          return;
        }
        setSyncError(extractErrorMsg(err, 'Could not load live store data from server.'));
      });
    return () => { mounted = false; };
  }, [token, expireSession, adminSetCategories, adminSetCatalog]);

  const newCustomOrderCount = customOrders.filter((c) => c.status === 'NEW').length;
  const openReturnsCount = returnsList.filter((r) => r.status === 'CONFIRMED' || r.status === 'REQUESTED').length;

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row" style={{ backgroundColor: ADMIN_BG, fontFamily: 'var(--font-mono)' }}>
      {/* ── Mobile Admin Header ── */}
      <div
        className="lg:hidden flex items-center justify-between px-4 py-3 border-b"
        style={{ backgroundColor: ADMIN_SURFACE, borderColor: ADMIN_BORDER }}
      >
        <div className="flex items-center gap-2">
          <Shield size={14} style={{ color: ADMIN_CHAMPAGNE }} />
          <span style={{ color: '#F3F1EC', fontFamily: 'var(--font-serif)', fontSize: '1.2rem' }}>Heliora Admin</span>
        </div>
        <button
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          style={{ ...btnSecondaryStyle, padding: '6px 10px' }}
          aria-label="Toggle admin menu"
        >
          {mobileNavOpen ? <X size={15} /> : <Menu size={15} />}
          {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
        </button>
      </div>

      {/* ── Sidebar ── */}
      <aside
        className={`${mobileNavOpen ? 'flex' : 'hidden'} lg:flex lg:w-60 flex-shrink-0 flex-col lg:sticky lg:top-0 lg:h-screen overflow-y-auto`}
        style={{
          backgroundColor: ADMIN_SURFACE,
          borderRight: `1px solid ${ADMIN_BORDER}`,
          padding: '24px 0',
        }}
      >
        {/* Logo area */}
        <div className="hidden lg:block" style={{ padding: '0 20px 24px', borderBottom: `1px solid ${ADMIN_BORDER}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <Shield size={14} style={{ color: ADMIN_CHAMPAGNE }} />
            <span style={{ color: ADMIN_CHAMPAGNE, fontSize: '0.65rem', letterSpacing: '0.2em', textTransform: 'uppercase' }}>Admin Console</span>
          </div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.4rem', color: '#F3F1EC', fontWeight: 300 }}>Heliora</div>
          <div style={{ fontSize: '0.55rem', color: ADMIN_STONE, letterSpacing: '0.15em', textTransform: 'uppercase' }}>
            Store Admin
          </div>
        </div>

        {/* Nav items */}
        <nav style={{ padding: '8px 0', flex: 1 }}>
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => selectTab(item.id)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 20px',
                background: activeTab === item.id ? `rgba(197,168,128,0.10)` : 'transparent',
                border: 'none',
                borderLeft: activeTab === item.id ? `2px solid ${ADMIN_CHAMPAGNE}` : '2px solid transparent',
                color: activeTab === item.id ? ADMIN_CHAMPAGNE : ADMIN_STONE,
                fontSize: '0.68rem',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.18s',
              }}
            >
              {item.icon}
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.id === 'custom-orders' && newCustomOrderCount > 0 && (
                <span
                  style={{
                    backgroundColor: '#CC2244',
                    color: '#FFFFFF',
                    fontSize: '0.55rem',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 999,
                  }}
                >
                  {newCustomOrderCount}
                </span>
              )}
              {item.id === 'returns' && openReturnsCount > 0 && (
                <span
                  style={{
                    backgroundColor: ADMIN_CHAMPAGNE,
                    color: ADMIN_BG,
                    fontSize: '0.55rem',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 999,
                  }}
                >
                  {openReturnsCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Footer */}
        <div className="hidden lg:block" style={{ padding: '16px 20px', borderTop: `1px solid ${ADMIN_BORDER}`, fontSize: '0.55rem', color: ADMIN_STONE }}>
          HELIORA ADMIN v2.1 · MULTI-CATEGORY
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-10">
        {syncError && (
          <div
            className="mb-5 p-4 flex items-center justify-between gap-3"
            style={{ backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.72rem' }}
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={16} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
              <span>{syncError}</span>
            </div>
            <button onClick={() => setSyncError(null)} style={{ background: 'none', border: 'none', color: ADMIN_STONE, cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'overview' && <OverviewModule orders={adminOrders} onTabChange={selectTab} />}
            {activeTab === 'categories' && <CategoryManager />}
            {activeTab === 'catalog' && <CatalogManager onManageCategories={() => selectTab('categories')} />}
            {activeTab === 'pricing' && <PricingMatrixManager />}
            {activeTab === 'orders' && (
              <OrderPipelineManager
                orders={adminOrders}
                loading={ordersLoading}
                onRefresh={loadAdminOrders}
                onOpenReturns={() => selectTab('returns')}
                onOrderUpdated={(updated) =>
                  setAdminOrders((prev) =>
                    prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o))
                  )
                }
                onOrderDeleted={(id) => {
                  setAdminOrders((prev) => prev.filter((o) => o.id !== id));
                  setReturnsList((prev) => prev.filter((r) => r.orderId !== id));
                }}
              />
            )}
            {activeTab === 'returns' && (
              <ReturnsManager
                returns={returnsList}
                loading={returnsLoading}
                onRefresh={loadReturns}
                onReturnUpdated={(updated) =>
                  setReturnsList((prev) =>
                    prev.map((r) => (r.id === updated.id ? updated : r))
                  )
                }
              />
            )}
            {activeTab === 'custom-orders' && (
              <CustomOrdersManager
                requests={customOrders}
                loading={customOrdersLoading}
                onRefresh={loadCustomOrders}
                onUpdated={(updated) =>
                  setCustomOrders((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                }
                onDeleted={(id) =>
                  setCustomOrders((prev) => prev.filter((r) => r.id !== id))
                }
              />
            )}
            {activeTab === 'cms' && <StorefrontCmsManager />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 1: Executive Overview
// ─────────────────────────────────────────────────────────────
function OverviewModule({
  orders,
  onTabChange,
}: {
  orders: Order[];
  onTabChange: (tab: AdminTab) => void;
}) {
  const { catalog, categories } = useJewelryStore();

  const totalRevenue = orders
    .filter((o) => o.paymentStatus === 'CAPTURED')
    .reduce((s, o) => s + Number(o.totalUSD ?? o.totalAmount ?? 0), 0);
  const activeOrders = orders.filter(
    (o) => o.orderStatus !== 'CANCELLED' && o.orderStatus !== 'COMPLETED'
  ).length;

  const kpis = [
    {
      label: 'Total Revenue',
      value: `₹${totalRevenue.toLocaleString('en-IN')}`,
      sub: `From ${orders.length} orders`,
      icon: <DollarSign size={18} style={{ color: ADMIN_CHAMPAGNE }} />,
      color: ADMIN_CHAMPAGNE,
    },
    {
      label: 'Active Orders',
      value: String(activeOrders),
      sub: `In progress`,
      icon: <Gem size={18} style={{ color: '#6AC8E8' }} />,
      color: '#6AC8E8',
    },
    {
      label: 'Total Products',
      value: String(catalog.length),
      sub: `Across ${categories.length} categories`,
      icon: <Package size={18} style={{ color: '#8AC88A' }} />,
      color: '#8AC88A',
    },
    {
      label: 'Categories Live',
      value: String(categories.filter((c) => c.isActive !== false).length),
      sub: `Visible on storefront`,
      icon: <FolderTree size={18} style={{ color: '#E8B86A' }} />,
      color: '#E8B86A',
    },
  ];

  return (
    <div>
      <PageHeader title="Executive Overview" subtitle="Real-time store intelligence & operations hub" />

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
        {kpis.map((kpi) => (
          <div key={kpi.label} style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, padding: '20px 24px', borderRadius: 2 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
              {kpi.icon}
              <ArrowUpRight size={12} style={{ color: ADMIN_STONE }} />
            </div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: '#F3F1EC', fontWeight: 300 }}>{kpi.value}</div>
            <div style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: kpi.color, marginTop: 2, marginBottom: 4 }}>{kpi.label}</div>
            <div style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2 }}>
          <div style={{ padding: '16px 24px', borderBottom: `1px solid ${ADMIN_BORDER}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.65rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>Recent Orders</span>
            <button onClick={() => onTabChange('orders')} style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.58rem' }}>
              View All <ArrowRight size={10} />
            </button>
          </div>
          <div>
            {orders.map((order, i) => (
              <div key={order.id} style={{ padding: '12px 24px', borderBottom: i < orders.length - 1 ? `1px solid ${ADMIN_BORDER}` : 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#F3F1EC', marginBottom: 2 }}>{order.orderNumber}</div>
                  <div style={{ fontSize: '0.6rem', color: ADMIN_STONE }}>{STAGE_LABELS[order.currentStage]?.label}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.72rem', color: ADMIN_CHAMPAGNE }}>₹{order.totalUSD.toLocaleString('en-IN')}</div>
                  <StagePill stage={order.currentStage} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2 }}>
          <div style={{ padding: '16px 24px', borderBottom: `1px solid ${ADMIN_BORDER}` }}>
            <span style={{ fontSize: '0.65rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>Quick Actions</span>
          </div>
          <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { label: '+ Manage / Add Categories', tab: 'categories' as AdminTab, icon: <FolderTree size={13} /> },
              { label: '+ Add New Product', tab: 'catalog' as AdminTab, icon: <Plus size={13} /> },
              { label: 'Manage Orders', tab: 'orders' as AdminTab, icon: <ChevronRight size={13} /> },
              { label: 'Edit Homepage Hero', tab: 'cms' as AdminTab, icon: <Globe size={13} /> },
            ].map((action) => (
              <button
                key={action.label}
                onClick={() => onTabChange(action.tab)}
                style={{
                  ...btnSecondaryStyle,
                  justifyContent: 'space-between',
                  borderColor: ADMIN_BORDER,
                  padding: '12px 16px',
                  fontSize: '0.68rem',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{action.icon}{action.label}</span>
                <ArrowRight size={11} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Catalog summary */}
      <div style={{ marginTop: 24, backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: '16px 24px' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <span style={{ fontSize: '0.65rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>
            Catalog Summary — {catalog.length} Products across {categories.length} Categories
          </span>
          <button onClick={() => onTabChange('categories')} style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.58rem' }}>
            Manage Categories <ArrowRight size={10} />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {categories.map((cat) => {
            const count = catalog.filter(
              (p) => p.categoryId === cat.id || p.category.toUpperCase() === cat.code.toUpperCase()
            ).length;
            return (
              <div key={cat.id} style={{ textAlign: 'center', padding: '12px 8px', border: `1px solid ${ADMIN_BORDER}` }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', color: '#F3F1EC' }}>{count}</div>
                <div style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{cat.name}</div>
                <div style={{ fontSize: '0.52rem', color: ADMIN_STONE, marginTop: 2 }}>
                  {cat.isJewelry ? 'Jewelry Config' : 'Standard'} {!cat.isActive && '· Hidden'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 2: Category Manager
// ─────────────────────────────────────────────────────────────
function CategoryManager() {
  const {
    categories,
    catalog,
    adminAddCategory,
    adminUpdateCategory,
    adminDeleteCategory,
    fetchCategories,
  } = useJewelryStore();

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleToggleActive = async (cat: Category) => {
    setErrorBanner(null);
    setBusyId(cat.id);
    try {
      const updated = await adminApi.updateCategory(cat.id, { isActive: !cat.isActive });
      adminUpdateCategory(cat.id, updated);
    } catch (err) {
      setErrorBanner(extractErrorMsg(err, 'Failed to update category status'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cat: Category) => {
    setErrorBanner(null);
    setBusyId(cat.id);
    try {
      await adminApi.deleteCategory(cat.id);
      adminDeleteCategory(cat.id);
      setDeleteTarget(null);
    } catch (err) {
      setErrorBanner(extractErrorMsg(err, 'Could not delete category'));
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader title="Categories" subtitle="Create and manage storefront categories, slugs, and product experience types">
        <button
          style={btnPrimaryStyle}
          onClick={() => {
            setErrorBanner(null);
            setEditingCategory(null);
            setIsDrawerOpen(true);
          }}
        >
          <Plus size={13} /> Add Category
        </button>
      </PageHeader>

      {errorBanner && (
        <div
          className="mb-5 p-4 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.72rem' }}
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={16} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} style={{ background: 'none', border: 'none', color: ADMIN_STONE, cursor: 'pointer' }}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const productCount = catalog.filter(
            (p) => p.categoryId === cat.id || p.category.toUpperCase() === cat.code.toUpperCase()
          ).length;

          return (
            <div
              key={cat.id}
              style={{
                backgroundColor: ADMIN_SURFACE,
                border: `1px solid ${ADMIN_BORDER}`,
                borderRadius: 2,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-sm flex-shrink-0 flex items-center justify-center text-[0.65rem] font-mono"
                      style={{
                        backgroundColor: (cat.accentColor || '#C5A880') + '26',
                        border: `1px solid ${cat.accentColor || '#C5A880'}`,
                        color: '#F3F1EC',
                      }}
                    >
                      {cat.code}
                    </div>
                    <div className="min-w-0">
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', color: '#F3F1EC', fontWeight: 300 }}>
                        {cat.name}
                      </div>
                      <div style={{ fontSize: '0.6rem', color: ADMIN_STONE }}>
                        /collections/{cat.slug}
                      </div>
                    </div>
                  </div>
                  <button
                    disabled={busyId === cat.id}
                    onClick={() => handleToggleActive(cat)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                    title={cat.isActive ? 'Active on storefront' : 'Hidden from storefront'}
                  >
                    {cat.isActive
                      ? <><ToggleRight size={18} style={{ color: ADMIN_SUCCESS }} /><span style={{ fontSize: '0.58rem', color: ADMIN_SUCCESS }}>Active</span></>
                      : <><ToggleLeft size={18} style={{ color: ADMIN_STONE }} /><span style={{ fontSize: '0.58rem', color: ADMIN_STONE }}>Hidden</span></>
                    }
                  </button>
                </div>

                {cat.description && (
                  <p style={{ fontSize: '0.68rem', color: ADMIN_STONE, marginTop: 12, lineHeight: 1.5 }}>
                    {cat.description}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t flex items-center justify-between gap-2 flex-wrap" style={{ borderColor: ADMIN_BORDER }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    style={{
                      fontSize: '0.55rem',
                      padding: '2px 7px',
                      border: `1px solid ${cat.isJewelry ? 'rgba(197,168,128,0.4)' : 'rgba(138,134,126,0.35)'}`,
                      color: cat.isJewelry ? ADMIN_CHAMPAGNE : '#F3F1EC',
                    }}
                  >
                    {cat.isJewelry ? 'Jewelry Configurator' : 'Standard Product'}
                  </span>
                  <span style={{ fontSize: '0.58rem', color: ADMIN_STONE }}>
                    {productCount} {productCount === 1 ? 'product' : 'products'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <ActionIconBtn
                    icon={<Edit3 size={12} />}
                    title="Edit Category"
                    onClick={() => {
                      setErrorBanner(null);
                      setEditingCategory(cat);
                      setIsDrawerOpen(true);
                    }}
                  />
                  <ActionIconBtn
                    icon={<Trash2 size={12} />}
                    title="Delete Category"
                    onClick={() => setDeleteTarget(cat)}
                    danger
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delete confirmation */}
      {deleteTarget && (
        <Overlay onClose={() => setDeleteTarget(null)}>
          <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, padding: 28, maxWidth: 420, width: '90vw', borderRadius: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <AlertCircle size={18} style={{ color: ADMIN_DANGER }} />
              <span style={{ fontSize: '0.82rem', color: '#F3F1EC' }}>Delete Category "{deleteTarget.name}"</span>
            </div>
            <p style={{ fontSize: '0.7rem', color: ADMIN_STONE, marginBottom: 22, lineHeight: 1.6 }}>
              Categories that still contain products cannot be deleted until their products are reassigned or removed.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button style={{ ...btnPrimaryStyle, backgroundColor: ADMIN_DANGER, color: '#fff' }} onClick={() => handleDelete(deleteTarget)}>
                Delete Category
              </button>
              <button style={btnSecondaryStyle} onClick={() => setDeleteTarget(null)}>Cancel</button>
            </div>
          </div>
        </Overlay>
      )}

      {/* Add / Edit Category Drawer */}
      {isDrawerOpen && (
        <CategoryFormDrawer
          category={editingCategory}
          onClose={() => { setIsDrawerOpen(false); setEditingCategory(null); }}
          onSave={async (payload) => {
            if (editingCategory) {
              const updated = await adminApi.updateCategory(editingCategory.id, payload);
              adminUpdateCategory(editingCategory.id, updated);
            } else {
              const created = await adminApi.createCategory(payload);
              adminAddCategory(created);
            }
            void fetchCategories();
            setIsDrawerOpen(false);
            setEditingCategory(null);
          }}
        />
      )}
    </div>
  );
}

function CategoryFormDrawer({
  category,
  onClose,
  onSave,
}: {
  category: Category | null;
  onClose: () => void;
  onSave: (payload: AdminCategoryInput) => Promise<void>;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(category));
  const [code, setCode] = useState(category?.code ?? '');
  const [codeEdited, setCodeEdited] = useState(Boolean(category));
  const [description, setDescription] = useState(category?.description ?? '');
  const [accentColor, setAccentColor] = useState(category?.accentColor ?? '#C5A880');
  const [imageUrl, setImageUrl] = useState(category?.imageUrl ?? '');
  const [isJewelry, setIsJewelry] = useState(category?.isJewelry ?? false);
  const [displayOrder, setDisplayOrder] = useState(category?.displayOrder ?? 10);
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autoSlug = (val: string) =>
    val.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  const autoCode = (val: string) => {
    const words = val.replace(/[^a-zA-Z0-9\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) return words.slice(0, 4).map((w) => w[0]).join('').toUpperCase();
    return (words[0] || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugEdited) setSlug(autoSlug(val));
    if (!codeEdited) setCode(autoCode(val));
  };

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Category name is required.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        slug: slug.trim() || autoSlug(name),
        code: code.trim() || undefined,
        description: description.trim(),
        accentColor,
        imageUrl: imageUrl.trim() || undefined,
        isJewelry,
        supportsConfigurator: isJewelry,
        displayOrder: Number(displayOrder) || 0,
        isActive,
      });
    } catch (err) {
      setError(extractErrorMsg(err, 'Failed to save category. Ensure name and slug are unique.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', stiffness: 300, damping: 35 }}
      className="fixed right-0 top-0 h-screen w-full max-w-[520px] z-[100] overflow-y-auto"
      style={{
        backgroundColor: ADMIN_SURFACE,
        borderLeft: `1px solid ${ADMIN_BORDER}`,
        boxShadow: '-32px 0 80px rgba(0,0,0,0.5)',
      }}
    >
      <div style={{ padding: '20px 28px', borderBottom: `1px solid ${ADMIN_BORDER}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, backgroundColor: ADMIN_SURFACE, zIndex: 1 }}>
        <div>
          <div style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE, marginBottom: 2 }}>
            {category ? 'Edit Category' : 'New Store Category'}
          </div>
          <div style={{ fontSize: '1rem', color: '#F3F1EC', fontFamily: 'var(--font-serif)' }}>
            {name || 'Untitled Category'}
          </div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: ADMIN_STONE }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {error && (
          <div style={{ padding: 12, backgroundColor: 'rgba(204,34,68,0.14)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={15} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <FormSection title="Category Identity">
          <FormField label="Category Name *">
            <input
              style={inputStyle}
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Timepieces, Leather Goods, Fragrances..."
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="URL Slug *">
              <input
                style={inputStyle}
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(autoSlug(e.target.value));
                }}
                placeholder="e.g. timepieces"
              />
            </FormField>
            <FormField label="Short Code (SKU Prefix)">
              <input
                style={inputStyle}
                value={code}
                onChange={(e) => {
                  setCodeEdited(true);
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
                }}
                placeholder="Auto-generated if blank"
              />
            </FormField>
          </div>

          <FormField label="Description">
            <textarea
              rows={2}
              style={{ ...inputStyle, resize: 'vertical' }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief editorial description shown on category page..."
            />
          </FormField>
        </FormSection>

        <FormSection title="Product Mode & Presentation">
          <div>
            <label style={labelStyle}>Product Experience</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsJewelry(false)}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  border: `1px solid ${!isJewelry ? ADMIN_CHAMPAGNE : ADMIN_BORDER}`,
                  backgroundColor: !isJewelry ? 'rgba(197,168,128,0.12)' : 'transparent',
                  cursor: 'pointer',
                  borderRadius: 2,
                }}
              >
                <div style={{ fontSize: '0.7rem', color: !isJewelry ? ADMIN_CHAMPAGNE : '#F3F1EC', marginBottom: 4 }}>
                  Standard Product
                </div>
                <div style={{ fontSize: '0.58rem', color: ADMIN_STONE, lineHeight: 1.4 }}>
                  Clean product detail page with fixed pricing. Jewelry fields optional.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setIsJewelry(true)}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  border: `1px solid ${isJewelry ? ADMIN_CHAMPAGNE : ADMIN_BORDER}`,
                  backgroundColor: isJewelry ? 'rgba(197,168,128,0.12)' : 'transparent',
                  cursor: 'pointer',
                  borderRadius: 2,
                }}
              >
                <div style={{ fontSize: '0.7rem', color: isJewelry ? ADMIN_CHAMPAGNE : '#F3F1EC', marginBottom: 4 }}>
                  Jewelry Configurator
                </div>
                <div style={{ fontSize: '0.58rem', color: ADMIN_STONE, lineHeight: 1.4 }}>
                  Full parametric metals, gemstones, cuts, settings & sizing.
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Accent Color">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} style={{ width: 36, height: 32, border: 'none', cursor: 'pointer', borderRadius: 2 }} />
                <input style={{ ...inputStyle, flex: 1 }} value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
              </div>
            </FormField>
            <FormField label="Display Order">
              <input type="number" min={0} style={inputStyle} value={displayOrder} onChange={(e) => setDisplayOrder(Number(e.target.value))} />
            </FormField>
          </div>

          <ImageUrlFieldWithPreview
            label="Category Image (optional — Upload a file or paste URL)"
            value={imageUrl}
            onChange={setImageUrl}
            placeholder="https://res.cloudinary.com/.../image/upload/..."
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} style={{ accentColor: ADMIN_CHAMPAGNE }} />
            <span style={{ fontSize: '0.68rem', color: '#F3F1EC' }}>Visible in Storefront Navigation &amp; Home</span>
          </label>
        </FormSection>

        <div style={{ display: 'flex', gap: 12, paddingTop: 8, borderTop: `1px solid ${ADMIN_BORDER}` }}>
          <button style={btnPrimaryStyle} disabled={saving} onClick={handleSubmit}>
            <Save size={13} /> {saving ? 'Saving...' : category ? 'Save Changes' : 'Create Category'}
          </button>
          <button style={btnSecondaryStyle} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 3: Catalog Manager
// ─────────────────────────────────────────────────────────────
function CatalogManager({ onManageCategories }: { onManageCategories: () => void }) {
  const {
    catalog,
    categories,
    adminSetCatalog,
    adminAddProduct,
    adminUpdateProduct,
    adminDeleteProduct,
    adminToggleProductStatus,
  } = useJewelryStore();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [editingProduct, setEditingProduct] = useState<JewelryProduct | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const filtered = useMemo(() =>
    catalog.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.slug.toLowerCase().includes(search.toLowerCase()) ||
        (p.sku ?? '').toLowerCase().includes(search.toLowerCase());
      const matchCat =
        categoryFilter === 'ALL' ||
        p.categoryId === categoryFilter ||
        p.category.toUpperCase() === categoryFilter.toUpperCase();
      return matchSearch && matchCat;
    }),
    [catalog, search, categoryFilter]
  );

  const handleDuplicate = async (product: JewelryProduct) => {
    setErrorBanner(null);
    const stamp = Date.now().toString().slice(-4);
    const payload: Partial<JewelryProduct> = {
      name: `${product.name} (Copy)`,
      slug: `${product.slug}-copy-${stamp}`,
      category: product.category,
      categoryId: product.categoryId ?? undefined,
      style: product.style,
      shortDescription: product.shortDescription,
      price: product.price ?? product.baseCraftsmanshipFee,
      compareAtPrice: product.compareAtPrice ?? null,
      baseCraftsmanshipFee: product.baseCraftsmanshipFee,
      metalWeightGrams: product.metalWeightGrams,
      availableMetals: product.availableMetals,
      availableMetalColors: product.availableMetalColors,
      availableStones: product.availableStones,
      availableCuts: product.availableCuts,
      availableSettings: product.availableSettings,
      availableCaratWeights: product.availableCaratWeights,
      defaultConfig: product.defaultConfig,
      isConfigurable: product.isConfigurable,
      sku: product.sku ?? undefined,
      stockQuantity: product.stockQuantity ?? null,
      specifications: product.specifications ?? null,
      customOptions: product.customOptions ?? [],
      imagePlaceholderColor: product.imagePlaceholderColor,
      studioImageUrl: product.studioImageUrl ?? undefined,
      lifestyleImageUrl: product.lifestyleImageUrl ?? undefined,
      galleryImages: getProductGalleryUrls(product),
      tags: product.tags,
      isNew: product.isNew,
      isBestseller: product.isBestseller,
      isReturnable: Boolean(product.isReturnable),
      isActive: product.isActive,
    };
    try {
      const created = await adminApi.createProduct(payload);
      adminAddProduct(created);
    } catch (err) {
      setErrorBanner(extractErrorMsg(err, 'Failed to duplicate product'));
    }
  };

  const handleToggleReturnable = async (product: JewelryProduct) => {
    setErrorBanner(null);
    const nextVal = !product.isReturnable;
    try {
      const updated = await adminApi.updateProduct(product.id, { isReturnable: nextVal });
      adminUpdateProduct(product.id, updated);
    } catch (err) {
      setErrorBanner(extractErrorMsg(err, 'Failed to update return option'));
    }
  };

  const handleDelete = async (id: string) => {
    setErrorBanner(null);
    try {
      await adminApi.deleteProduct(id);
      adminDeleteProduct(id);
      setDeleteConfirm(null);
    } catch (err) {
      setErrorBanner(extractErrorMsg(err, 'Failed to delete product'));
      setDeleteConfirm(null);
    }
  };

  const handleToggleStatus = async (product: JewelryProduct) => {
    setErrorBanner(null);
    const nextActive = product.isActive === false;
    adminToggleProductStatus(product.id);
    try {
      await adminApi.updateProduct(product.id, { isActive: nextActive });
    } catch (err) {
      adminToggleProductStatus(product.id);
      setErrorBanner(extractErrorMsg(err, 'Failed to update product status'));
    }
  };

  return (
    <div>
      <PageHeader title="Product Catalog" subtitle="Create, edit and publish jewelry and multi-category products">
        <button style={btnSecondaryStyle} onClick={onManageCategories}>
          <FolderTree size={13} /> Categories
        </button>
        <button style={btnPrimaryStyle} onClick={() => { setErrorBanner(null); setEditingProduct(null); setIsCreating(true); }}>
          <Plus size={13} /> Add Product
        </button>
      </PageHeader>

      {errorBanner && (
        <div
          className="mb-5 p-4 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.72rem' }}
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={16} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} style={{ background: 'none', border: 'none', color: ADMIN_STONE, cursor: 'pointer' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 mb-5 md:items-center">
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: ADMIN_STONE }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, slug, or SKU..."
            style={{ ...inputStyle, paddingLeft: 32 }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCategoryFilter('ALL')}
            style={{
              ...btnSecondaryStyle,
              fontSize: '0.58rem',
              padding: '6px 12px',
              backgroundColor: categoryFilter === 'ALL' ? 'rgba(197,168,128,0.15)' : 'transparent',
              color: categoryFilter === 'ALL' ? ADMIN_CHAMPAGNE : ADMIN_STONE,
              borderColor: categoryFilter === 'ALL' ? ADMIN_CHAMPAGNE : ADMIN_BORDER,
            }}
          >
            ALL
          </button>
          {categories.map((cat) => {
            const isSelected = categoryFilter === cat.id || categoryFilter === cat.code;
            return (
              <button
                key={cat.id}
                onClick={() => setCategoryFilter(cat.code)}
                style={{
                  ...btnSecondaryStyle,
                  fontSize: '0.58rem',
                  padding: '6px 12px',
                  backgroundColor: isSelected ? 'rgba(197,168,128,0.15)' : 'transparent',
                  color: isSelected ? ADMIN_CHAMPAGNE : ADMIN_STONE,
                  borderColor: isSelected ? ADMIN_CHAMPAGNE : ADMIN_BORDER,
                }}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product Table (scrollable on narrow screens) */}
      <div className="overflow-x-auto" style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2 }}>
        <div className="min-w-[820px]">
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.1fr 0.9fr 0.9fr 0.95fr 0.85fr 110px', padding: '10px 20px', borderBottom: `1px solid ${ADMIN_BORDER}`, backgroundColor: ADMIN_PANEL }}>
            {['Product', 'Category', 'Price / Labor', 'Type / Weight', 'Returns', 'Status', 'Actions'].map((h) => (
              <span key={h} style={{ fontSize: '0.58rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: ADMIN_STONE }}>{h}</span>
            ))}
          </div>

          {filtered.map((product, i) => {
            const catObj = categories.find(
              (c) => c.id === product.categoryId || c.code.toUpperCase() === product.category.toUpperCase()
            );
            const displayPrice = product.price ?? product.baseCraftsmanshipFee;
            const isConfigurable = product.isConfigurable !== false;

            return (
              <div
                key={product.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1.1fr 0.9fr 0.9fr 0.95fr 0.85fr 110px',
                  padding: '12px 20px',
                  borderBottom: i < filtered.length - 1 ? `1px solid ${ADMIN_BORDER}` : 'none',
                  alignItems: 'center',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = ADMIN_PANEL)}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <div className="pr-3 flex items-center gap-3 min-w-0">
                  <AdminProductThumb product={product} />
                  <div className="min-w-0">
                    <div className="truncate" style={{ fontSize: '0.78rem', color: '#F3F1EC', marginBottom: 2 }}>{product.name}</div>
                    <div className="truncate" style={{ fontSize: '0.58rem', color: ADMIN_STONE }}>
                      {product.slug}
                      {(product.customOptions?.length ?? 0) > 0 && ` · ${product.customOptions!.length} option(s)`}
                    </div>
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '0.62rem', color: ADMIN_CHAMPAGNE, padding: '2px 6px', border: `1px solid rgba(197,168,128,0.3)`, borderRadius: 2 }}>
                    {catObj?.name ?? product.category}
                  </span>
                </div>
                <div style={{ fontSize: '0.72rem', color: '#F3F1EC' }}>₹{Number(displayPrice).toLocaleString('en-IN')}</div>
                <div style={{ fontSize: '0.66rem', color: ADMIN_STONE }}>
                  {isConfigurable ? `${product.metalWeightGrams}g · Config` : 'Standard'}
                </div>
                <div>
                  <button
                    onClick={() => handleToggleReturnable(product)}
                    title="Click to toggle whether customers can return this product"
                    style={{
                      background: product.isReturnable ? 'rgba(45,138,90,0.14)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${product.isReturnable ? ADMIN_SUCCESS : ADMIN_BORDER}`,
                      color: product.isReturnable ? '#68D391' : ADMIN_STONE,
                      fontSize: '0.56rem',
                      padding: '3px 8px',
                      borderRadius: 2,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <RotateCcw size={10} />
                    {product.isReturnable ? 'Returnable' : 'No Return'}
                  </button>
                </div>
                <div>
                  <button
                    onClick={() => handleToggleStatus(product)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    {product.isActive !== false
                      ? <><ToggleRight size={18} style={{ color: ADMIN_SUCCESS }} /><span style={{ fontSize: '0.6rem', color: ADMIN_SUCCESS }}>Active</span></>
                      : <><ToggleLeft size={18} style={{ color: ADMIN_STONE }} /><span style={{ fontSize: '0.6rem', color: ADMIN_STONE }}>Draft</span></>
                    }
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <ActionIconBtn icon={<Edit3 size={12} />} title="Edit" onClick={() => { setEditingProduct(product); setIsCreating(true); }} />
                  <ActionIconBtn icon={<Copy size={12} />} title="Duplicate" onClick={() => handleDuplicate(product)} />
                  <ActionIconBtn
                    icon={<Trash2 size={12} />}
                    title="Delete"
                    onClick={() => setDeleteConfirm(product.id)}
                    danger
                  />
                </div>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: ADMIN_STONE, fontSize: '0.72rem' }}>
              No products found matching your filters.
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation */}
      {deleteConfirm && (
        <Overlay onClose={() => setDeleteConfirm(null)}>
          <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, padding: 32, maxWidth: 420, width: '90vw', borderRadius: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <AlertCircle size={18} style={{ color: ADMIN_DANGER }} />
              <span style={{ fontSize: '0.8rem', color: '#F3F1EC' }}>Confirm Delete</span>
            </div>
            <p style={{ fontSize: '0.72rem', color: ADMIN_STONE, marginBottom: 24, lineHeight: 1.6 }}>
              This will permanently remove the product from the catalog and it will no longer appear on the storefront.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button style={{ ...btnPrimaryStyle, backgroundColor: ADMIN_DANGER, color: '#fff' }} onClick={() => handleDelete(deleteConfirm)}>
                Delete Product
              </button>
              <button style={btnSecondaryStyle} onClick={() => setDeleteConfirm(null)}>Cancel</button>
            </div>
          </div>
        </Overlay>
      )}

      {/* Add / Edit Drawer */}
      {isCreating && (
        <ProductFormDrawer
          product={editingProduct}
          categories={categories}
          onClose={() => { setIsCreating(false); setEditingProduct(null); }}
          onSave={async (payload) => {
            if (editingProduct) {
              const updated = await adminApi.updateProduct(editingProduct.id, payload);
              adminUpdateProduct(editingProduct.id, updated);
            } else {
              const created = await adminApi.createProduct(payload);
              adminAddProduct(created);
            }
            adminApi.getProducts()
              .then((prods) => { if (Array.isArray(prods)) adminSetCatalog(prods); })
              .catch(() => {});
            setIsCreating(false);
            setEditingProduct(null);
          }}
        />
      )}
    </div>
  );
}

// ─── Product Form Drawer (Adapts to Jewelry vs Standard Categories) ──────
function ProductFormDrawer({
  product,
  categories,
  onClose,
  onSave,
}: {
  product: JewelryProduct | null;
  categories: Category[];
  onClose: () => void;
  onSave: (p: Partial<JewelryProduct>) => Promise<void>;
}) {
  const defaultCat = categories[0];
  const initialCat = product
    ? categories.find((c) => c.id === product.categoryId || c.code === product.category) ?? defaultCat
    : defaultCat;

  const initialConfigurable = Boolean(product?.isConfigurable === true);

  const [form, setForm] = useState<Partial<JewelryProduct>>(() => ({
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    category: product?.category ?? initialCat?.code ?? 'RG',
    categoryId: product?.categoryId ?? initialCat?.id ?? undefined,
    style: product?.style ?? (initialConfigurable ? 'SL' : 'STD'),
    shortDescription: product?.shortDescription ?? '',
    price: product?.price ?? product?.baseCraftsmanshipFee ?? 250,
    compareAtPrice: product?.compareAtPrice ?? null,
    baseCraftsmanshipFee: product?.baseCraftsmanshipFee ?? product?.price ?? 250,
    metalWeightGrams: product?.metalWeightGrams ?? (initialConfigurable ? 3.5 : 0),
    availableMetals: product?.availableMetals ?? (initialConfigurable ? ['14K', '18K'] : []),
    availableMetalColors: product?.availableMetalColors ?? (initialConfigurable ? ['YG', 'WG'] : []),
    availableStones: product?.availableStones ?? (initialConfigurable ? ['WLD'] : []),
    availableCuts: product?.availableCuts ?? (initialConfigurable ? ['RND', 'OV'] : []),
    availableSettings: product?.availableSettings ?? (initialConfigurable ? ['CLW', 'BEZ'] : []),
    availableCaratWeights: product?.availableCaratWeights ?? (initialConfigurable ? [0.5, 1.0, 1.5] : []),
    isConfigurable: initialConfigurable,
    sku: product?.sku ?? '',
    stockQuantity: product?.stockQuantity ?? null,
    studioImageUrl: product?.studioImageUrl ?? '',
    lifestyleImageUrl: product?.lifestyleImageUrl ?? '',
    imagePlaceholderColor: product?.imagePlaceholderColor ?? initialCat?.accentColor ?? '#C5A880',
    tags: product?.tags ?? [],
    isNew: product?.isNew ?? false,
    isBestseller: product?.isBestseller ?? false,
    isReturnable: Boolean(product?.isReturnable ?? false),
    isActive: product?.isActive ?? true,
  }));

  const [tagsText, setTagsText] = useState((product?.tags ?? []).join(', '));
  const [imageUrls, setImageUrls] = useState<string[]>(() => {
    const existing = getProductGalleryUrls(product);
    return existing.length > 0 ? existing : [''];
  });
  const [customOptions, setCustomOptions] = useState<ProductOption[]>(
    () => (Array.isArray(product?.customOptions) ? product.customOptions : [])
  );
  const [specRows, setSpecRows] = useState<{ key: string; value: string }[]>(() => {
    if (product?.specifications) {
      return Object.entries(product.specifications).map(([key, value]) => ({
        key,
        value: String(value),
      }));
    }
    return [];
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCategory = categories.find(
    (c) => c.id === form.categoryId || c.code === form.category
  );

  const update = (key: keyof JewelryProduct, value: any) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleCategoryChange = (catId: string) => {
    const cat = categories.find((c) => c.id === catId);
    if (!cat) return;
    setForm((f) => ({
      ...f,
      categoryId: cat.id,
      category: cat.code,
      isConfigurable: cat.supportsConfigurator,
      style: cat.supportsConfigurator ? (f.style === 'STD' ? 'SL' : f.style) : 'STD',
      availableMetals: cat.supportsConfigurator && (f.availableMetals?.length ?? 0) === 0 ? ['14K', '18K'] : f.availableMetals,
      availableMetalColors: cat.supportsConfigurator && (f.availableMetalColors?.length ?? 0) === 0 ? ['YG', 'WG'] : f.availableMetalColors,
      availableStones: cat.supportsConfigurator && (f.availableStones?.length ?? 0) === 0 ? ['WLD'] : f.availableStones,
      availableCuts: cat.supportsConfigurator && (f.availableCuts?.length ?? 0) === 0 ? ['RND'] : f.availableCuts,
      availableSettings: cat.supportsConfigurator && (f.availableSettings?.length ?? 0) === 0 ? ['CLW'] : f.availableSettings,
      availableCaratWeights: cat.supportsConfigurator && (f.availableCaratWeights?.length ?? 0) === 0 ? [0.5, 1.0] : f.availableCaratWeights,
    }));
  };

  const toggleArrayItem = <T,>(key: keyof JewelryProduct, val: T) => {
    const arr = (form[key] as T[]) ?? [];
    const next = arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val];
    update(key, next);
  };

  const isJewelryMode = Boolean(form.isConfigurable);

  const skuPreview = isJewelryMode
    ? `${form.category}-${form.style}-${form.availableCuts?.[0] ?? 'RND'}-${form.availableMetals?.[0] ?? '18K'}${form.availableMetalColors?.[0] ?? 'YG'}-${form.availableStones?.[0] ?? 'WLD'}`
    : (form.sku || `${form.category || 'STD'}-${(form.slug || form.name || 'ITEM').toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 12)}`);

  const handleSave = async () => {
    setError(null);
    if (!form.name?.trim()) {
      setError('Product name is required.');
      return;
    }

    if (form.name.trim().length > 200) {
      setError('Product name must be 200 characters or fewer.');
      return;
    }

    if ((form.shortDescription ?? '').trim().length > 2000) {
      setError('Short description must be 2000 characters or fewer.');
      return;
    }

    const rawStock = form.stockQuantity;
    if (rawStock !== null && rawStock !== undefined && String(rawStock) !== '') {
      const parsedStock = Number(rawStock);
      if (!Number.isInteger(parsedStock) || parsedStock < 0) {
        setError('Stock quantity must be a whole number (0 or greater).');
        return;
      }
    }

    const cleanedImageUrls: string[] = [];
    const seenUrls = new Set<string>();
    for (let i = 0; i < imageUrls.length; i += 1) {
      const trimmedUrl = (imageUrls[i] ?? '').trim();
      if (!trimmedUrl) continue;
      const check = inspectImageUrl(trimmedUrl);
      if (!check.validFormat) {
        setError(`Image ${i + 1}: ${check.error}`);
        return;
      }
      if (!seenUrls.has(trimmedUrl)) {
        seenUrls.add(trimmedUrl);
        cleanedImageUrls.push(trimmedUrl);
      }
    }

    const cleanedOptions: ProductOption[] = [];
    const seenOptionNames = new Set<string>();
    for (const opt of customOptions) {
      const name = opt.name.trim();
      if (!name) {
        setError('Every customer-selectable option must have a name (or remove blank options).');
        return;
      }
      const lowerName = name.toLowerCase();
      if (seenOptionNames.has(lowerName)) {
        setError(`Duplicate option name "${name}". Each option on a product must have a unique name.`);
        return;
      }
      seenOptionNames.add(lowerName);

      const choices = (opt.choices ?? []).map((c) => c.trim()).filter(Boolean);
      if ((opt.type === 'dropdown' || opt.type === 'pills') && choices.length === 0) {
        setError(`Option "${name}" uses ${opt.type === 'dropdown' ? 'Dropdown' : 'Choice Buttons'} and needs at least one choice.`);
        return;
      }
      cleanedOptions.push({
        id: opt.id || `opt-${Date.now()}-${cleanedOptions.length}`,
        name,
        type: opt.type,
        choices: opt.type === 'text' ? [] : choices,
        required: Boolean(opt.required),
        placeholder: opt.type === 'text' ? (opt.placeholder?.trim() || '') : '',
      });
    }

    setSaving(true);
    let finalImageUrls = cleanedImageUrls;
    try {
      const resolvedUrls: string[] = [];
      for (let i = 0; i < cleanedImageUrls.length; i += 1) {
        const imgUrl = cleanedImageUrls[i];
        if (/^data:image\//i.test(imgUrl)) {
          const file = await dataUrlToFile(imgUrl, i + 1);
          const uploaded = await adminApi.uploadImage(file);
          resolvedUrls.push(uploaded.url);
        } else {
          resolvedUrls.push(imgUrl);
        }
      }
      finalImageUrls = resolvedUrls;
    } catch (err) {
      setSaving(false);
      setError(extractErrorMsg(err, 'Could not upload local image before saving product.'));
      return;
    }

    const slug =
      form.slug?.trim() ||
      form.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const specsRecord: Record<string, string> = {};
    specRows.forEach((r) => {
      if (r.key.trim() && r.value.trim()) {
        specsRecord[r.key.trim()] = r.value.trim();
      }
    });

    const priceNum = Number(form.price ?? form.baseCraftsmanshipFee ?? 0);
    const compareAtRaw = form.compareAtPrice;
    const compareAtNum =
      compareAtRaw !== null && compareAtRaw !== undefined && String(compareAtRaw) !== ''
        ? Number(compareAtRaw)
        : null;
    const laborNum = isJewelryMode ? Number(form.baseCraftsmanshipFee ?? priceNum) : priceNum;

    const payload: Partial<JewelryProduct> = {
      name: form.name.trim(),
      slug,
      category: form.category ?? selectedCategory?.code ?? 'STD',
      categoryId: (form.categoryId || selectedCategory?.id) || undefined,
      style: isJewelryMode ? (form.style || 'SL') : 'STD',
      shortDescription: (form.shortDescription ?? '').trim(),
      price: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
      compareAtPrice: compareAtNum !== null && Number.isFinite(compareAtNum) && compareAtNum > 0 ? compareAtNum : null,
      baseCraftsmanshipFee: Number.isFinite(laborNum) && laborNum >= 0 ? laborNum : 0,
      metalWeightGrams: isJewelryMode ? Number(form.metalWeightGrams || 0) : 0,
      isConfigurable: isJewelryMode,
      sku: form.sku?.trim() || '',
      stockQuantity: form.stockQuantity !== null && form.stockQuantity !== undefined && String(form.stockQuantity) !== ''
        ? Math.trunc(Number(form.stockQuantity))
        : null,
      specifications: Object.keys(specsRecord).length > 0 ? specsRecord : null,
      customOptions: cleanedOptions,
      galleryImages: finalImageUrls,
      studioImageUrl: finalImageUrls[0] ?? '',
      lifestyleImageUrl: finalImageUrls[1] ?? '',
      imagePlaceholderColor: form.imagePlaceholderColor ?? '#C5A880',
      tags: parsedTags,
      isNew: Boolean(form.isNew),
      isBestseller: Boolean(form.isBestseller),
      isReturnable: Boolean(form.isReturnable),
      isActive: form.isActive !== false,
      ...(isJewelryMode
        ? {
            availableMetals: form.availableMetals ?? ['18K'],
            availableMetalColors: form.availableMetalColors ?? ['YG'],
            availableStones: form.availableStones ?? ['WLD'],
            availableCuts: form.availableCuts ?? ['RND'],
            availableSettings: form.availableSettings ?? ['CLW'],
            availableCaratWeights: form.availableCaratWeights ?? [1.0],
            defaultConfig: {
              category: form.category ?? 'RG',
              style: form.style ?? 'SL',
              setting: form.availableSettings?.[0] ?? 'CLW',
              cut: form.availableCuts?.[0] ?? 'RND',
              caratWeight: form.availableCaratWeights?.[0] ?? 1.0,
              metalPurity: form.availableMetals?.[0] ?? '18K',
              metalColor: form.availableMetalColors?.[0] ?? 'YG',
              stone: form.availableStones?.[0] ?? 'WLD',
              orientation: 'NS',
              stoneCount: 1,
              quantity: 1,
            },
          }
        : {
            availableMetals: [],
            availableMetalColors: [],
            availableStones: [],
            availableCuts: [],
            availableSettings: [],
            availableCaratWeights: [],
            defaultConfig: {
              category: form.category ?? 'STD',
              style: 'STD',
              quantity: 1,
            } as any,
          }),
    };

    try {
      await onSave(payload);
    } catch (err) {
      setError(extractErrorMsg(err, 'Failed to save product'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', stiffness: 300, damping: 35 }}
      className="fixed right-0 top-0 h-screen w-full max-w-[580px] z-[100] overflow-y-auto"
      style={{
        backgroundColor: ADMIN_SURFACE,
        borderLeft: `1px solid ${ADMIN_BORDER}`,
        boxShadow: '-32px 0 80px rgba(0,0,0,0.5)',
      }}
    >
      {/* Header */}
      <div style={{ padding: '20px 28px', borderBottom: `1px solid ${ADMIN_BORDER}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, backgroundColor: ADMIN_SURFACE, zIndex: 1 }}>
        <div>
          <div style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE, marginBottom: 2 }}>
            {product ? 'Edit' : 'New'} {isJewelryMode ? 'Jewelry Piece' : 'Product'}
          </div>
          <div style={{ fontSize: '1rem', color: '#F3F1EC', fontFamily: 'var(--font-serif)' }}>
            {form.name || 'Untitled Product'}
          </div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: ADMIN_STONE }}>
          <X size={18} />
        </button>
      </div>

      {/* Form */}
      <div style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {error && (
          <div style={{ padding: 12, backgroundColor: 'rgba(204,34,68,0.14)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={15} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Basic info */}
        <FormSection title="Basic Information">
          <FormField label="Product Name *">
            <input style={inputStyle} value={form.name ?? ''} onChange={(e) => update('name', e.target.value)} placeholder="e.g. Signature Chronograph or Georgian Ring" />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Slug (URL)">
              <input style={inputStyle} value={form.slug ?? ''} onChange={(e) => update('slug', e.target.value)} placeholder="auto-generated-from-name" />
            </FormField>
            <FormField label="Category *">
              <select
                style={selectStyle}
                value={selectedCategory?.id ?? ''}
                onChange={(e) => handleCategoryChange(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.isJewelry ? 'Jewelry' : 'Standard'})
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '8px 10px', border: `1px solid ${ADMIN_BORDER}`, backgroundColor: ADMIN_PANEL }}>
            <input
              type="checkbox"
              checked={isJewelryMode}
              onChange={(e) => update('isConfigurable', e.target.checked)}
              style={{ accentColor: ADMIN_CHAMPAGNE }}
            />
            <span style={{ fontSize: '0.65rem', color: '#F3F1EC' }}>
              Enable 3D Jewelry Configurator (metals, gemstones, cuts &amp; sizing)
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isJewelryMode ? (
              <FormField label="Style">
                <select style={selectStyle} value={form.style} onChange={(e) => update('style', e.target.value as JewelryStyle)}>
                  {STYLE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </FormField>
            ) : (
              <FormField label="SKU (optional)">
                <input style={inputStyle} value={form.sku ?? ''} onChange={(e) => update('sku', e.target.value)} placeholder="e.g. WT-CHRONO-01" />
              </FormField>
            )}
            <FormField label="Card Accent Color">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="color" value={form.imagePlaceholderColor ?? '#C5A880'} onChange={(e) => update('imagePlaceholderColor', e.target.value)} style={{ width: 36, height: 32, border: 'none', cursor: 'pointer', borderRadius: 2 }} />
                <input style={{ ...inputStyle, flex: 1 }} value={form.imagePlaceholderColor ?? ''} onChange={(e) => update('imagePlaceholderColor', e.target.value)} />
              </div>
            </FormField>
          </div>

          <FormField label={`Short Description (${(form.shortDescription ?? '').length}/2000)`}>
            <textarea rows={2} maxLength={2000} style={{ ...inputStyle, resize: 'vertical' }} value={form.shortDescription ?? ''} onChange={(e) => update('shortDescription', e.target.value)} placeholder="Concise description shown on cards and detail page..." />
          </FormField>
        </FormSection>

        {/* Pricing & Media */}
        <FormSection title={isJewelryMode ? 'Pricing & Weight' : 'Pricing, Inventory & Media'}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isJewelryMode ? (
              <>
                <FormField label="Base Labor Cost (₹ INR)">
                  <input type="number" style={inputStyle} value={form.baseCraftsmanshipFee ?? ''} onChange={(e) => update('baseCraftsmanshipFee', Number(e.target.value))} placeholder="1500" />
                </FormField>
                <FormField label="Metal Weight (grams)">
                  <input type="number" style={inputStyle} value={form.metalWeightGrams ?? ''} onChange={(e) => update('metalWeightGrams', Number(e.target.value))} placeholder="3.5" step="0.1" />
                </FormField>
              </>
            ) : (
              <>
                <FormField label="Selling Price (₹ INR) *">
                  <input type="number" min={0} step="0.01" style={inputStyle} value={form.price ?? form.baseCraftsmanshipFee ?? ''} onChange={(e) => { update('price', Number(e.target.value)); update('baseCraftsmanshipFee', Number(e.target.value)); }} placeholder="749" />
                </FormField>
                <FormField label="Original Price / MRP (₹ — optional discount)">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    style={inputStyle}
                    value={form.compareAtPrice ?? ''}
                    onChange={(e) => update('compareAtPrice', e.target.value === '' ? null : Number(e.target.value))}
                    placeholder="e.g. 1499 (shows % OFF)"
                  />
                </FormField>
                <FormField label="Stock Quantity (optional)">
                  <input
                    type="number"
                    min={0}
                    step="1"
                    style={inputStyle}
                    value={form.stockQuantity ?? ''}
                    onChange={(e) => update('stockQuantity', e.target.value === '' ? null : Number(e.target.value))}
                    placeholder="Leave blank if made to order"
                  />
                </FormField>
                {Number(form.compareAtPrice) > Number(form.price ?? form.baseCraftsmanshipFee ?? 0) && Number(form.price ?? form.baseCraftsmanshipFee ?? 0) > 0 && (
                  <div className="flex items-end pb-1">
                    <span
                      style={{
                        fontSize: '0.68rem',
                        color: '#2D8A5A',
                        border: '1px solid rgba(45,138,90,0.4)',
                        backgroundColor: 'rgba(45,138,90,0.12)',
                        padding: '7px 12px',
                        borderRadius: 2,
                      }}
                    >
                      Live badge: {Math.round(((Number(form.compareAtPrice) - Number(form.price ?? form.baseCraftsmanshipFee ?? 0)) / Number(form.compareAtPrice)) * 100)}% OFF
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label style={{ ...labelStyle, marginBottom: 0 }}>
                Product Images ({imageUrls.filter((u) => u.trim()).length} added — Multiple Images Supported)
              </label>
              <button
                type="button"
                onClick={() => setImageUrls((prev) => [...prev, ''])}
                style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.56rem' }}
              >
                <Plus size={11} /> Add Image URL
              </button>
            </div>

            {imageUrls.map((urlVal, idx) => (
              <div
                key={idx}
                style={{
                  backgroundColor: ADMIN_PANEL,
                  border: `1px solid ${ADMIN_BORDER}`,
                  padding: 12,
                  borderRadius: 2,
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                    {idx === 0 ? 'Image 1 (Primary Card & Gallery)' : `Image ${idx + 1} (Gallery)`}
                  </span>
                  <div className="flex items-center gap-1">
                    {idx > 0 && (
                      <ActionIconBtn
                        icon={<ChevronUp size={12} />}
                        title="Move up"
                        onClick={() =>
                          setImageUrls((prev) => {
                            const copy = [...prev];
                            [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                            return copy;
                          })
                        }
                      />
                    )}
                    {idx < imageUrls.length - 1 && (
                      <ActionIconBtn
                        icon={<ChevronDown size={12} />}
                        title="Move down"
                        onClick={() =>
                          setImageUrls((prev) => {
                            const copy = [...prev];
                            [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                            return copy;
                          })
                        }
                      />
                    )}
                    {imageUrls.length > 1 && (
                      <ActionIconBtn
                        icon={<Trash2 size={12} />}
                        title="Remove image slot"
                        onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                        danger
                      />
                    )}
                  </div>
                </div>
                <ImageUrlFieldWithPreview
                  label="HTTPS / Cloudinary Image URL"
                  value={urlVal}
                  onChange={(nextVal) =>
                    setImageUrls((prev) => prev.map((u, i) => (i === idx ? nextVal : u)))
                  }
                  placeholder="https://res.cloudinary.com/<cloud>/image/upload/..."
                />
              </div>
            ))}

            <p style={{ fontSize: '0.58rem', color: ADMIN_STONE, lineHeight: 1.5 }}>
              Click <strong style={{ color: ADMIN_CHAMPAGNE }}>Upload Image</strong> to add a photo directly from your computer (PNG, JPG, WebP, GIF up to 5 MB), or paste a direct HTTPS image URL (e.g. from <code style={{ color: ADMIN_CHAMPAGNE }}>res.cloudinary.com</code>). Add multiple images to show a thumbnail gallery on the product page.
            </p>
          </div>
        </FormSection>

        {/* Jewelry-only customization axes */}
        {isJewelryMode && (
          <FormSection title="Jewelry Configurator Axes (3D / Parametric)">
            <CheckboxGroup
              label="Available Metals"
              options={METAL_OPTIONS}
              selected={(form.availableMetals ?? []) as string[]}
              onToggle={(v) => toggleArrayItem('availableMetals', v as MetalPurity)}
            />
            <CheckboxGroup
              label="Metal Colors"
              options={METAL_COLOR_OPTIONS}
              selected={(form.availableMetalColors ?? []) as string[]}
              onToggle={(v) => toggleArrayItem('availableMetalColors', v as MetalColor)}
            />
            <CheckboxGroup
              label="Stone Types"
              options={STONE_OPTIONS}
              selected={(form.availableStones ?? []) as string[]}
              onToggle={(v) => toggleArrayItem('availableStones', v as StoneType)}
            />
            <CheckboxGroup
              label="Stone Cuts"
              options={CUT_OPTIONS}
              selected={(form.availableCuts ?? []) as string[]}
              onToggle={(v) => toggleArrayItem('availableCuts', v as StoneCut)}
            />
            <CheckboxGroup
              label="Setting Styles"
              options={SETTING_OPTIONS}
              selected={(form.availableSettings ?? []) as string[]}
              onToggle={(v) => toggleArrayItem('availableSettings', v as SettingStyle)}
            />
          </FormSection>
        )}

        {/* Customer-Selectable Options (for any category: crochet, tote bags, ladies' bags, bracelets, jewelry, etc.) */}
        <FormSection title="Customer-Selectable Options (Interactive)">
          <p style={{ fontSize: '0.6rem', color: ADMIN_STONE, lineHeight: 1.5, marginTop: -6 }}>
            Define choices or text fields customers must or may select before adding to bag (e.g. Color, Size, Strap Style, Material, Finish, Bracelet Length). Saved with cart &amp; order items.
          </p>
          <CustomOptionsEditor options={customOptions} onChange={setCustomOptions} />
        </FormSection>

        {/* Descriptive Specifications (Read-Only Product Info) */}
        <FormSection title="Descriptive Specifications (Read-Only Info)">
          <p style={{ fontSize: '0.6rem', color: ADMIN_STONE, lineHeight: 1.5, marginTop: -6 }}>
            Informational product details displayed on the product page (not selectable by customers).
          </p>
          <div className="space-y-2">
            {specRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_32px] gap-2 items-center">
                <input
                  style={inputStyle}
                  value={row.key}
                  onChange={(e) =>
                    setSpecRows((rows) => rows.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)))
                  }
                  placeholder="Label (e.g. Dimensions)"
                />
                <input
                  style={inputStyle}
                  value={row.value}
                  onChange={(e) =>
                    setSpecRows((rows) => rows.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                  }
                  placeholder="Value (e.g. 34 × 28 × 12 cm)"
                />
                <ActionIconBtn
                  icon={<X size={12} />}
                  title="Remove"
                  onClick={() => setSpecRows((rows) => rows.filter((_, i) => i !== idx))}
                  danger
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() => setSpecRows((rows) => [...rows, { key: '', value: '' }])}
              style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem' }}
            >
              <Plus size={11} /> Add Specification Row
            </button>
          </div>
        </FormSection>

        {/* Tags & Badges */}
        <FormSection title="Metadata & Badges">
          <FormField label="Tags (comma-separated)">
            <input
              style={inputStyle}
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="e.g. gift, limited-edition, heritage"
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.isNew} onChange={(e) => update('isNew', e.target.checked)} style={{ accentColor: ADMIN_CHAMPAGNE }} />
              <span style={{ fontSize: '0.68rem', color: '#F3F1EC' }}>Mark as New</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.isBestseller} onChange={(e) => update('isBestseller', e.target.checked)} style={{ accentColor: ADMIN_CHAMPAGNE }} />
              <span style={{ fontSize: '0.68rem', color: '#F3F1EC' }}>Bestseller Badge</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={form.isActive !== false} onChange={(e) => update('isActive', e.target.checked)} style={{ accentColor: ADMIN_CHAMPAGNE }} />
              <span style={{ fontSize: '0.68rem', color: '#F3F1EC' }}>Active / Published</span>
            </label>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '10px 12px', border: `1px solid ${form.isReturnable ? ADMIN_SUCCESS : ADMIN_BORDER}`, backgroundColor: form.isReturnable ? 'rgba(45,138,90,0.10)' : ADMIN_PANEL, borderRadius: 2, marginTop: 8 }}>
            <input type="checkbox" checked={Boolean(form.isReturnable)} onChange={(e) => update('isReturnable', e.target.checked)} style={{ accentColor: ADMIN_SUCCESS }} />
            <span style={{ fontSize: '0.68rem', color: '#F3F1EC' }}>
              <strong>Allow Return Option</strong> — Customers can request a return for this item (auto-emails 4–5 days pickup confirmation)
            </span>
          </label>
        </FormSection>

        {/* SKU Preview */}
        <div style={{ backgroundColor: ADMIN_PANEL, border: `1px solid ${ADMIN_BORDER}`, padding: '12px 16px', borderRadius: 2 }}>
          <div style={{ ...labelStyle, marginBottom: 8 }}>SKU / Reference Preview</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: ADMIN_CHAMPAGNE, letterSpacing: '0.1em' }}>{skuPreview}</div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12, paddingTop: 8, borderTop: `1px solid ${ADMIN_BORDER}` }}>
          <button style={btnPrimaryStyle} disabled={saving} onClick={handleSave}>
            <Save size={13} /> {saving ? 'Saving...' : product ? 'Save Changes' : 'Create Product'}
          </button>
          <button style={btnSecondaryStyle} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 4: Pricing Matrix Manager
// ─────────────────────────────────────────────────────────────
function PricingMatrixManager() {
  const { pricingRates, adminUpdatePricingRates } = useJewelryStore();
  const [draft, setDraft] = useState<PricingRates>(JSON.parse(JSON.stringify(pricingRates)));
  const [saved, setSaved] = useState(false);

  const updateMetal = (key: keyof PricingRates['metalPurityRate'], val: number) =>
    setDraft((d) => ({ ...d, metalPurityRate: { ...d.metalPurityRate, [key]: val } }));

  const updateStone = (key: keyof PricingRates['stoneTypeRate'], val: number) =>
    setDraft((d) => ({ ...d, stoneTypeRate: { ...d.stoneTypeRate, [key]: val } }));

  const updateCut = (key: keyof PricingRates['cutPremiumMultiplier'], val: number) =>
    setDraft((d) => ({ ...d, cutPremiumMultiplier: { ...d.cutPremiumMultiplier, [key]: val } }));

  // Simulator: 1.0ct 14K Yellow Gold Ring, base fee $400, weight 4.2g
  const simConfig = useMemo(() => ({
    category: 'RG' as const, style: '5S' as const, setting: 'CLW' as const, cut: 'RND' as const,
    caratWeight: 1.0, metalPurity: '14K' as const, metalColor: 'YG' as const, stone: 'WLD' as const,
    orientation: 'NS' as const, stoneCount: 1, quantity: 1,
  }), []);
  const livePrice = calculatePriceUSDWithRates(simConfig, 400, 4.2, draft);
  const originalPrice = calculatePriceUSDWithRates(simConfig, 400, 4.2, pricingRates);
  const priceDelta = livePrice - originalPrice;

  const handlePublish = async () => {
    adminUpdatePricingRates(draft);
    await adminApi.updatePricingMatrix(draft);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div>
      <PageHeader title="Pricing Matrix" subtitle="Control the global pricing engine — changes reflect instantly across all configurators">
        <button style={btnPrimaryStyle} onClick={handlePublish}>
          {saved ? <><CheckCircle size={13} /> Published!</> : <><Save size={13} /> Publish New Pricing Matrix</>}
        </button>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Metal Rates */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<Gem size={14} />}>Metal Rates (₹ per gram)</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
            {([
              { key: '9K' as const, label: '9K Yellow Gold (37.5%)' },
              { key: '14K' as const, label: '14K Gold (58.3%)' },
              { key: '18K' as const, label: '18K Gold (75%)' },
              { key: 'PT950' as const, label: 'Platinum 950' },
            ]).map(({ key, label }) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ flex: 1, fontSize: '0.72rem', color: '#F3F1EC' }}>{label}</span>
                <span style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>₹/g</span>
                <input
                  type="number"
                  value={draft.metalPurityRate[key]}
                  onChange={(e) => updateMetal(key, Number(e.target.value))}
                  style={{ ...inputStyle, width: 80, textAlign: 'right' }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Gemstone Rates */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<FlaskConical size={14} />}>Gemstone Rates (₹ per carat)</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
            {([
              { key: 'WLD' as const, label: 'Lab-Grown Diamond (D-F, VS2+)' },
              { key: 'NTD' as const, label: 'Natural Diamond' },
              { key: 'SAP' as const, label: 'Ceylon Sapphire' },
              { key: 'EMR' as const, label: 'Zambian Emerald' },
              { key: 'RBY' as const, label: 'Ruby' },
            ]).map(({ key, label }) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ flex: 1, fontSize: '0.72rem', color: '#F3F1EC' }}>{label}</span>
                <span style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>₹/ct</span>
                <input
                  type="number"
                  value={draft.stoneTypeRate[key]}
                  onChange={(e) => updateStone(key, Number(e.target.value))}
                  style={{ ...inputStyle, width: 80, textAlign: 'right' }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Cut Multipliers */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<Scissors size={14} />}>Stone Cut Premium Multipliers</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
            {([
              { key: 'RND' as const, label: 'Round Brilliant' },
              { key: 'OV' as const, label: 'Oval' },
              { key: 'EMC' as const, label: 'Emerald Cut' },
              { key: 'HT' as const, label: 'Heart' },
              { key: 'PR' as const, label: 'Pear' },
              { key: 'MQ' as const, label: 'Marquise' },
            ]).map(({ key, label }) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ flex: 1, fontSize: '0.72rem', color: '#F3F1EC' }}>{label}</span>
                <span style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>×</span>
                <input
                  type="number"
                  step="0.01"
                  value={draft.cutPremiumMultiplier[key]}
                  onChange={(e) => updateCut(key, Number(e.target.value))}
                  style={{ ...inputStyle, width: 80, textAlign: 'right' }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Live Simulator */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<BarChart3 size={14} />}>Live Price Simulator</SectionTitle>
          <p style={{ fontSize: '0.65rem', color: ADMIN_STONE, marginTop: 8, marginBottom: 24, lineHeight: 1.6 }}>
            Sample: 1.0 ct Round Brilliant · 14K Yellow Gold · White Lab Diamond · Base ₹400 labor · 4.2g metal
          </p>
          <div style={{ backgroundColor: ADMIN_PANEL, padding: 24, borderRadius: 2, textAlign: 'center', border: `1px solid ${ADMIN_BORDER}` }}>
            <div style={{ fontSize: '0.6rem', color: ADMIN_STONE, textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Published Price</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', color: ADMIN_STONE, textDecoration: 'line-through', marginBottom: 4 }}>
              ₹{originalPrice.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '0.6rem', color: ADMIN_STONE, marginBottom: 16 }}>→ With new rates:</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '2.8rem', color: ADMIN_CHAMPAGNE, fontWeight: 300 }}>
              ₹{livePrice.toLocaleString('en-IN')}
            </div>
            <div style={{ marginTop: 12, fontSize: '0.68rem', color: priceDelta >= 0 ? '#8AC88A' : ADMIN_DANGER }}>
              {priceDelta >= 0 ? '+' : ''}₹{priceDelta.toFixed(0)} INR vs current
            </div>
          </div>
          <div style={{ marginTop: 16, fontSize: '0.6rem', color: ADMIN_STONE, lineHeight: 1.7 }}>
            <div>Metal: ₹{(4.2 * draft.metalPurityRate['14K'] * draft.metalColorPremium['YG']).toFixed(0)}</div>
            <div>Stone: ₹{(1.0 * draft.stoneTypeRate['WLD'] * draft.cutPremiumMultiplier['RND']).toFixed(0)}</div>
            <div>Labor: ₹400</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 5: Order Pipeline Manager
// ─────────────────────────────────────────────────────────────
function OrderPipelineManager({
  orders,
  loading,
  onRefresh,
  onOpenReturns,
  onOrderUpdated,
  onOrderDeleted,
}: {
  orders: Order[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenReturns: () => void;
  onOrderUpdated: (updated: Partial<Order> & { id: string }) => void;
  onOrderDeleted: (id: string) => void;
}) {
  const { cancelOrder, refundOrder } = useJewelryStore();
  const [selectedOrder, setSelectedOrder] = useState<string | null>(orders[0]?.id ?? null);
  const [trackingDraft, setTrackingDraft] = useState('');
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    host: string;
    port: number;
    secure?: boolean;
    sender: string | null;
    notificationEmail: string;
    lastError?: string | null;
    lastSuccessAt?: string | null;
  } | null>(null);
  const [waStatus, setWaStatus] = useState<{
    configured: boolean;
    officialNumber: string;
    hasTemplate: boolean;
    templateName: string | null;
    lastError?: string | null;
    lastSuccessAt?: string | null;
  } | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [togglingReturnIdx, setTogglingReturnIdx] = useState<number | null>(null);
  const [customEmailSubject, setCustomEmailSubject] = useState('');
  const [customEmailMessage, setCustomEmailMessage] = useState('');
  const [sendingCustomEmail, setSendingCustomEmail] = useState(false);

  const handleToggleOrderItemReturn = async (itemIndex: number, currentVal: boolean) => {
    if (!order) return;
    setTogglingReturnIdx(itemIndex);
    setActionError(null);
    try {
      const updated = await adminApi.updateOrderReturnOptions(order.id, [
        { itemIndex, isReturnable: !currentVal },
      ]);
      onOrderUpdated(updated);
      showStatus(!currentVal ? '✓ Return option enabled for this item' : '✓ Return option disabled for this item');
    } catch (err) {
      setActionError(extractErrorMsg(err, 'Failed to update item return option.'));
    } finally {
      setTogglingReturnIdx(null);
    }
  };

  const refreshEmailStatus = () => {
    adminApi
      .getEmailStatus()
      .then((s) => setEmailStatus(s))
      .catch(() => {});
  };

  const refreshWaStatus = () => {
    adminApi
      .getWhatsAppStatus()
      .then((s) => setWaStatus(s))
      .catch(() => {});
  };

  useEffect(() => {
    if (!selectedOrder && orders.length > 0) {
      setSelectedOrder(orders[0].id);
    }
  }, [orders, selectedOrder]);

  useEffect(() => {
    refreshEmailStatus();
    refreshWaStatus();
  }, []);

  const order = orders.find((o) => o.id === selectedOrder) ?? null;

  useEffect(() => {
    setTrackingDraft(order?.trackingNumber || '');
    if (order) {
      setCustomEmailSubject(`Update regarding your order ${order.orderNumber} | Heliora`);
      setCustomEmailMessage('');
    }
  }, [order?.id, order?.trackingNumber]);

  const handleSendCustomOrderEmail = async () => {
    if (!order) return;
    if (!customEmailSubject.trim() || !customEmailMessage.trim()) {
      setActionError('Please enter both an email subject and message before sending.');
      return;
    }
    setSendingCustomEmail(true);
    setActionError(null);
    try {
      const res = await adminApi.sendCustomerOrderEmail(order.id, {
        subject: customEmailSubject.trim(),
        message: customEmailMessage.trim(),
      });
      setCustomEmailMessage('');
      showStatus(`✓ Custom email sent to ${res.recipient || 'customer'}`);
    } catch (err) {
      setActionError(extractErrorMsg(err, 'Could not send email to customer.'));
    } finally {
      setSendingCustomEmail(false);
    }
  };

  const showStatus = (msg: string) => {
    setActionError(null);
    setActionStatus(msg);
    setTimeout(() => setActionStatus(null), 4000);
  };

  const handleTestEmail = async () => {
    setSendingEmail(true);
    setActionError(null);
    try {
      const res = await adminApi.sendTestEmail();
      showStatus(`✓ Test email sent to ${res.to}`);
    } catch (err) {
      setActionError(extractErrorMsg(err, 'Failed to send test email. Check SMTP_USER / SMTP_PASS in EC2 .env.'));
    } finally {
      setSendingEmail(false);
      refreshEmailStatus();
    }
  };

  const handleResendOrderEmail = async () => {
    if (!order) return;
    setSendingEmail(true);
    setActionError(null);
    try {
      const res = await adminApi.resendOrderEmail(order.id);
      const parts: string[] = [];
      if (res.storeEmailSent) parts.push(`store (${res.storeRecipient || emailStatus?.notificationEmail || 'Helioraelan.pvt.ltd@gmail.com'})`);
      if (res.customerEmailSent) parts.push(`customer (${res.customerRecipient || 'buyer'})`);
      const targetText = parts.length > 0 ? parts.join(' & ') : (emailStatus?.notificationEmail || 'Helioraelan.pvt.ltd@gmail.com');
      const invoiceText = res.invoiceAttached ? ' with PDF invoice' : '';
      showStatus(`✓ Order confirmation sent to ${targetText}${invoiceText}`);
      if (res.reason) {
        setActionError(`Partial issue: ${res.reason}`);
      }
    } catch (err) {
      setActionError(extractErrorMsg(err, 'Could not resend order email. Verify SMTP credentials on EC2.'));
    } finally {
      setSendingEmail(false);
    }
  };

  const handleResendOrderWhatsApp = async () => {
    if (!order) return;
    setSendingWa(true);
    setActionError(null);
    try {
      const res = await adminApi.resendOrderWhatsApp(order.id);
      if (res.sent) {
        showStatus(`✓ WhatsApp confirmation sent to ${res.to || 'customer'}`);
      } else if (res.notOnWhatsApp) {
        showStatus(`ℹ ${res.reason || 'Number not registered on WhatsApp — skipped.'}`);
      } else {
        setActionError(res.reason || 'Could not send WhatsApp confirmation.');
      }
    } catch (err) {
      setActionError(extractErrorMsg(err, 'Could not send WhatsApp message. Check Meta Cloud API vars in EC2 .env.'));
    } finally {
      setSendingWa(false);
      refreshWaStatus();
    }
  };

  const buildCustomerWhatsAppHref = (o: Order) => {
    const a = (o.shippingAddress ?? {}) as Record<string, any>;
    const raw = String(a.phone || '').replace(/\D/g, '');
    const digits = raw.length === 10 && /^[6-9]/.test(raw) ? `91${raw}` : raw.length === 11 && raw.startsWith('0') ? `91${raw.slice(1)}` : raw;
    if (digits.length < 10) return null;
    const name = a.fullName || a.name || 'Customer';
    const itemsText = (o.items || []).map((i: any) => `• ${i.productName || i.sku} x${i.quantity || 1}`).join('\n');
    const msg = [
      `Hello ${name}!`,
      '',
      `Your Heliora order *${o.orderNumber}* is confirmed (Total: ₹${Number(o.totalUSD ?? o.totalAmount ?? 0).toLocaleString('en-IN')}).`,
      itemsText ? `\nItems:\n${itemsText}` : '',
      '',
      'Estimated Delivery: *5 to 7 business days*.',
      'Your GST Tax Invoice has been sent to your email.',
      '',
      'Track order: https://helioraelan.in/account?tab=orders',
      '— Team Heliora'
    ].filter((line) => line !== undefined).join('\n');
    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  };

  const handleSetStage = async (stage: OrderStage) => {
    if (!order) return;
    setActionError(null);
    setActionStatus('Updating order status...');
    try {
      const updated = await adminApi.advanceOrderStage(order.id, stage, trackingDraft.trim() || undefined);
      onOrderUpdated({
        ...updated,
        currentStage: String(updated.currentStage || stage).toLowerCase() as OrderStage,
      });
      showStatus(`✓ Updated to ${STAGE_LABELS[stage]?.label || stage}`);
    } catch (err) {
      setActionStatus(null);
      setActionError(extractErrorMsg(err, 'Failed to update order status.'));
    }
  };

  const handleSaveTracking = async () => {
    if (!order) return;
    await handleSetStage((String(order.currentStage || 'specs_locked').toLowerCase() as OrderStage));
  };

  const handleRefund = async () => {
    if (!order) return;
    if (!window.confirm(`Issue a full Razorpay refund for Order ${order.orderNumber} (₹${Number(order.totalUSD ?? order.totalAmount ?? 0).toLocaleString('en-IN')})?`)) return;
    setActionStatus('Processing Razorpay refund...');
    setActionError(null);
    const ok = await refundOrder(order.id, 'Admin initiated refund');
    if (ok) {
      onOrderUpdated({ id: order.id, paymentStatus: 'REFUNDED', orderStatus: 'CANCELLED' });
      showStatus('✓ Refund recorded and dispatched');
    } else {
      setActionStatus(null);
      setActionError('Refund failed.');
    }
  };

  const handleCancel = async () => {
    if (!order) return;
    const reason = window.prompt('Enter cancellation reason:', 'Cancelled by store admin');
    if (!reason) return;
    setActionStatus('Cancelling order...');
    setActionError(null);
    const ok = await cancelOrder(order.id, reason);
    if (ok) {
      onOrderUpdated({ id: order.id, orderStatus: 'CANCELLED', cancellationReason: reason });
      showStatus('✓ Order marked CANCELLED');
    } else {
      setActionStatus(null);
      setActionError('Cancellation failed.');
    }
  };

  const handleDeleteOrder = async () => {
    if (!order) return;
    if (order.orderStatus !== 'CANCELLED') {
      setActionError('Only cancelled orders can be deleted.');
      return;
    }
    if (
      !window.confirm(
        `Permanently delete cancelled order ${order.orderNumber}?\nThis also removes its payment transaction log and any linked return requests. This cannot be undone.`
      )
    ) {
      return;
    }
    setActionStatus('Deleting order...');
    setActionError(null);
    try {
      const deletedId = order.id;
      const deletedNum = order.orderNumber;
      await adminApi.deleteOrder(deletedId);
      const remaining = orders.filter((o) => o.id !== deletedId);
      setSelectedOrder(remaining[0]?.id ?? null);
      onOrderDeleted(deletedId);
      showStatus(`✓ Order ${deletedNum} deleted`);
    } catch (err) {
      setActionStatus(null);
      setActionError(extractErrorMsg(err, 'Could not delete order.'));
    }
  };

  const addr = (order?.shippingAddress ?? {}) as Record<string, any>;
  const customerName =
    addr.fullName ||
    addr.name ||
    [order?.user?.firstName, order?.user?.lastName].filter(Boolean).join(' ') ||
    'Unknown Customer';
  const customerEmail = addr.email || order?.user?.email || 'Not provided';
  const customerPhone = addr.phone || 'Not provided';
  const street = addr.street || addr.line1 || '—';
  const city = addr.city || '—';
  const state = addr.state || '—';
  const postalCode = addr.postalCode || addr.postcode || '—';
  const country = addr.country || '—';
  const fullAddress = [street, city, state, postalCode, country].filter((x) => x && x !== '—').join(', ');
  const mapUrl =
    addr.googleMapsUrl ||
    (typeof addr.latitude === 'number' && typeof addr.longitude === 'number'
      ? `https://www.google.com/maps?q=${addr.latitude},${addr.longitude}`
      : null);

  return (
    <div>
      <PageHeader title="Orders" subtitle="Real customer orders, complete delivery & payment details, and email notifications">
        <button style={btnSecondaryStyle} onClick={onRefresh} disabled={loading}>
          <RefreshCw size={12} /> {loading ? 'Refreshing...' : 'Refresh Orders'}
        </button>
        <button style={btnPrimaryStyle} onClick={handleTestEmail} disabled={sendingEmail}>
          <Mail size={12} /> {sendingEmail ? 'Sending...' : 'Send Test Email'}
        </button>
      </PageHeader>

      {/* SMTP Status Banner */}
      {emailStatus && (
        <div
          className="mb-5 p-3.5 flex flex-col gap-1.5"
          style={{
            backgroundColor: !emailStatus.configured
              ? 'rgba(232,184,106,0.12)'
              : emailStatus.lastError
                ? 'rgba(204,34,68,0.10)'
                : 'rgba(45,138,90,0.12)',
            border: `1px solid ${!emailStatus.configured ? '#E8B86A' : emailStatus.lastError ? ADMIN_DANGER : ADMIN_SUCCESS}`,
            fontSize: '0.68rem',
            color: '#F3F1EC',
          }}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <Mail size={14} style={{ color: !emailStatus.configured ? '#E8B86A' : emailStatus.lastError ? ADMIN_DANGER : ADMIN_SUCCESS, flexShrink: 0 }} />
            {emailStatus.configured ? (
              <span>
                SMTP configured (<code style={{ color: ADMIN_CHAMPAGNE }}>{emailStatus.host}:{emailStatus.port}</code>) → <strong style={{ color: ADMIN_CHAMPAGNE }}>{emailStatus.notificationEmail}</strong>
                {emailStatus.lastSuccessAt && (
                  <span style={{ color: '#8FE0B0', marginLeft: 8 }}>
                    · Last sent {new Date(emailStatus.lastSuccessAt).toLocaleTimeString('en-IN')}
                  </span>
                )}
              </span>
            ) : (
              <span>
                <strong>Email not configured yet:</strong> Add <code style={{ color: ADMIN_CHAMPAGNE }}>SMTP_USER</code> and <code style={{ color: ADMIN_CHAMPAGNE }}>SMTP_PASS</code> (Gmail 16-char App Password) to your EC2 <code style={{ color: ADMIN_CHAMPAGNE }}>.env</code> file and run <code style={{ color: ADMIN_CHAMPAGNE }}>docker compose --env-file .env up -d --force-recreate backend</code>.
              </span>
            )}
          </div>
          {emailStatus.lastError && (
            <div style={{ color: '#FFB4C0', fontSize: '0.66rem', paddingLeft: 22 }}>
              Last SMTP error: {emailStatus.lastError}
            </div>
          )}
        </div>
      )}

      {/* WhatsApp Status Banner */}
      {waStatus && (
        <div
          className="mb-5 p-3.5 flex flex-col gap-1"
          style={{
            backgroundColor: waStatus.configured ? 'rgba(45,138,90,0.10)' : 'rgba(197,168,128,0.08)',
            border: `1px solid ${waStatus.configured ? ADMIN_SUCCESS : ADMIN_BORDER}`,
            fontSize: '0.66rem',
            color: '#F3F1EC',
          }}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <MessageCircle size={14} style={{ color: waStatus.configured ? ADMIN_SUCCESS : ADMIN_CHAMPAGNE, flexShrink: 0 }} />
            {waStatus.configured ? (
              <span>
                WhatsApp Cloud API active from <strong style={{ color: ADMIN_CHAMPAGNE }}>{waStatus.officialNumber}</strong>
                {waStatus.hasTemplate ? ` (template: ${waStatus.templateName})` : ' (direct text mode)'}
              </span>
            ) : (
              <span>
                <strong>WhatsApp Cloud API pending setup</strong> ({waStatus.officialNumber}) — add <code style={{ color: ADMIN_CHAMPAGNE }}>WHATSAPP_ACCESS_TOKEN</code>, <code style={{ color: ADMIN_CHAMPAGNE }}>WHATSAPP_PHONE_NUMBER_ID</code> &amp; <code style={{ color: ADMIN_CHAMPAGNE }}>WHATSAPP_TEMPLATE_NAME</code> to EC2 <code style={{ color: ADMIN_CHAMPAGNE }}>.env</code> for automatic sends. Meanwhile, use the 1-click <strong>WhatsApp Chat</strong> button on any order below.
              </span>
            )}
          </div>
          {waStatus.lastError && (
            <div style={{ color: '#FFB4C0', fontSize: '0.64rem', paddingLeft: 22 }}>
              Last WhatsApp error: {waStatus.lastError}
            </div>
          )}
        </div>
      )}

      {actionError && (
        <div
          className="mb-5 p-3.5 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.7rem' }}
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={15} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} style={{ background: 'none', border: 'none', color: ADMIN_STONE, cursor: 'pointer' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {orders.length === 0 ? (
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 48, textAlign: 'center', color: ADMIN_STONE, fontSize: '0.76rem' }}>
          No customer orders yet. Real orders will appear here automatically as soon as customers check out.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
          {/* Order list */}
          <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, overflow: 'hidden', maxHeight: '78vh', overflowY: 'auto' }}>
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${ADMIN_BORDER}` }}>
              <span style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>
                {orders.length} {orders.length === 1 ? 'Order' : 'Orders'}
              </span>
            </div>
            {orders.map((o) => {
              const oAddr = (o.shippingAddress ?? {}) as Record<string, any>;
              const oName = oAddr.fullName || oAddr.name || [o.user?.firstName, o.user?.lastName].filter(Boolean).join(' ') || o.user?.email || 'Customer';
              return (
                <button
                  key={o.id}
                  onClick={() => setSelectedOrder(o.id)}
                  style={{
                    width: '100%',
                    padding: '14px 16px',
                    background: selectedOrder === o.id ? 'rgba(197,168,128,0.1)' : 'transparent',
                    border: 'none',
                    borderBottom: `1px solid ${ADMIN_BORDER}`,
                    borderLeft: selectedOrder === o.id ? `2px solid ${ADMIN_CHAMPAGNE}` : '2px solid transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span style={{ fontSize: '0.72rem', color: '#F3F1EC' }}>{o.orderNumber}</span>
                    <span style={{ fontSize: '0.68rem', color: ADMIN_CHAMPAGNE }}>₹{Number(o.totalUSD ?? o.totalAmount ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="truncate" style={{ fontSize: '0.64rem', color: '#C9C5BC', marginBottom: 4 }}>{oName}</div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      style={{
                        fontSize: '0.54rem',
                        padding: '1px 6px',
                        border: `1px solid ${o.paymentStatus === 'CAPTURED' ? ADMIN_SUCCESS : o.paymentStatus === 'FAILED' ? ADMIN_DANGER : ADMIN_CHAMPAGNE}`,
                        color: o.paymentStatus === 'CAPTURED' ? ADMIN_SUCCESS : o.paymentStatus === 'FAILED' ? ADMIN_DANGER : ADMIN_CHAMPAGNE,
                      }}
                    >
                      {o.paymentStatus || 'PENDING'}
                    </span>
                    <span style={{ fontSize: '0.56rem', color: ADMIN_STONE }}>
                      {new Date(o.placedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Order detail */}
          {order ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Header */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', color: '#F3F1EC', marginBottom: 4 }}>
                      {order.orderNumber}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: ADMIN_STONE }}>
                      Placed {new Date(order.placedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                      <strong style={{ color: ADMIN_CHAMPAGNE }}>
                        ₹{Number(order.totalUSD ?? order.totalAmount ?? 0).toLocaleString('en-IN')} {order.currency || 'INR'}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={handleResendOrderEmail}
                      disabled={sendingEmail}
                      style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem', borderColor: ADMIN_CHAMPAGNE, color: ADMIN_CHAMPAGNE }}
                    >
                      <Mail size={11} /> Resend Order Email
                    </button>
                    {waStatus?.configured && (
                      <button
                        onClick={handleResendOrderWhatsApp}
                        disabled={sendingWa}
                        style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem', borderColor: ADMIN_SUCCESS, color: ADMIN_SUCCESS }}
                      >
                        <MessageCircle size={11} /> {sendingWa ? 'Sending...' : 'Resend WhatsApp'}
                      </button>
                    )}
                    {(() => {
                      const waHref = buildCustomerWhatsAppHref(order);
                      return waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem', borderColor: '#25D366', color: '#25D366', textDecoration: 'none' }}
                        >
                          <MessageCircle size={11} /> WhatsApp Chat
                        </a>
                      ) : null;
                    })()}
                    <StagePill stage={(String(order.currentStage || 'specs_locked').toLowerCase() as OrderStage)} large />
                  </div>
                </div>
                {actionStatus && (
                  <div className="mt-3" style={{ fontSize: '0.66rem', color: ADMIN_SUCCESS }}>
                    {actionStatus}
                  </div>
                )}
              </div>

              {/* Customer & Full Delivery Address */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 20 }}>
                  <SectionTitle icon={<Users size={14} />}>Customer Details</SectionTitle>
                  <div className="mt-3 space-y-2" style={{ fontSize: '0.7rem' }}>
                    <div>
                      <span style={{ color: ADMIN_STONE }}>Full Name: </span>
                      <span style={{ color: '#F3F1EC' }}>{customerName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Mail size={11} style={{ color: ADMIN_CHAMPAGNE }} />
                      <span style={{ color: '#F3F1EC', wordBreak: 'break-all' }}>{customerEmail}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone size={11} style={{ color: ADMIN_CHAMPAGNE }} />
                      <span style={{ color: '#F3F1EC' }}>{customerPhone}</span>
                    </div>
                    {order.user && (
                      <>
                        <div style={{ paddingTop: 6, borderTop: `1px solid ${ADMIN_BORDER}`, marginTop: 8, fontSize: '0.62rem', color: ADMIN_STONE }}>
                          Account Email: <span style={{ color: '#C9C5BC' }}>{order.user.email}</span>
                        </div>
                        <div style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>
                          Account Name: <span style={{ color: '#C9C5BC' }}>{[order.user.firstName, order.user.lastName].filter(Boolean).join(' ') || '—'}</span>
                        </div>
                        {order.user.createdAt && (
                          <div style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>
                            Joined: <span style={{ color: '#C9C5BC' }}>{new Date(order.user.createdAt).toLocaleDateString('en-IN')}</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 20 }}>
                  <SectionTitle icon={<MapPin size={14} />}>Delivery Address</SectionTitle>
                  <div className="mt-3 space-y-1.5" style={{ fontSize: '0.7rem', color: '#F3F1EC', lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 600 }}>{customerName}</div>
                    <div>{street}</div>
                    <div>
                      {city}, {state} — {postalCode}
                    </div>
                    <div>{country}</div>
                    <div style={{ fontSize: '0.64rem', color: ADMIN_STONE, paddingTop: 4 }}>
                      Phone: {customerPhone}
                    </div>
                    {fullAddress && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(`${customerName}\n${fullAddress}\nPhone: ${customerPhone}\nEmail: ${customerEmail}${mapUrl ? `\nMap: ${mapUrl}` : ''}`)}
                          style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.56rem' }}
                        >
                          <Copy size={10} /> Copy Full Address
                        </button>
                        {mapUrl && (
                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.56rem', borderColor: ADMIN_SUCCESS, color: '#68D391', textDecoration: 'none' }}
                          >
                            <ExternalLink size={10} /> Open in Google Maps
                          </a>
                        )}
                      </div>
                    )}
                    {addr.mapAddress && (
                      <div style={{ fontSize: '0.62rem', color: '#8FE0B0', paddingTop: 4 }}>
                        📍 {addr.mapAddress}
                      </div>
                    )}
                  </div>
                  {order.orderNotes && (
                    <div className="mt-3 p-2.5" style={{ backgroundColor: ADMIN_PANEL, borderLeft: `2px solid ${ADMIN_CHAMPAGNE}`, fontSize: '0.65rem', color: '#F3F1EC' }}>
                      <strong style={{ color: ADMIN_CHAMPAGNE }}>Order Notes:</strong> {order.orderNotes}
                    </div>
                  )}
                </div>
              </div>

              {/* Order Items */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SectionTitle icon={<Package size={14} />}>Ordered Items ({order.items?.length || 0})</SectionTitle>
                  {Array.isArray(order.returnRequests) && order.returnRequests.length > 0 && (
                    <button
                      type="button"
                      onClick={onOpenReturns}
                      style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.56rem', borderColor: ADMIN_CHAMPAGNE, color: ADMIN_CHAMPAGNE }}
                    >
                      <RotateCcw size={10} /> View {order.returnRequests.length} Return(s)
                    </button>
                  )}
                </div>
                <div className="space-y-3 mt-4">
                  {(order.items ?? []).map((item, idx) => {
                    const selectedEntries = item.selectedOptions
                      ? Object.entries(item.selectedOptions).filter(([, v]) => String(v ?? '').trim() !== '')
                      : [];
                    const qty = Number(item.quantity || 1);
                    const unitPrice = Number(item.priceUSD || 0);
                    const isItemReturnable = item.isReturnable === true;
                    return (
                      <div key={item.id || idx} style={{ backgroundColor: ADMIN_PANEL, border: `1px solid ${ADMIN_BORDER}`, padding: 14, borderRadius: 2 }}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div style={{ fontSize: '0.82rem', color: '#F3F1EC' }}>
                              {item.productName || item.productId || item.sku}
                            </div>
                            <div style={{ fontSize: '0.6rem', color: ADMIN_CHAMPAGNE, marginTop: 2 }}>
                              SKU: {item.sku || '—'} · Qty: {qty} · Unit: ₹{unitPrice.toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <button
                              type="button"
                              disabled={togglingReturnIdx === idx}
                              onClick={() => handleToggleOrderItemReturn(idx, isItemReturnable)}
                              title="Grant or revoke return eligibility for this specific order item"
                              style={{
                                background: isItemReturnable ? 'rgba(45,138,90,0.16)' : 'rgba(255,255,255,0.03)',
                                border: `1px solid ${isItemReturnable ? ADMIN_SUCCESS : ADMIN_BORDER}`,
                                color: isItemReturnable ? '#68D391' : ADMIN_STONE,
                                fontSize: '0.56rem',
                                padding: '4px 9px',
                                borderRadius: 2,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              <RotateCcw size={10} />
                              {togglingReturnIdx === idx
                                ? 'Updating...'
                                : isItemReturnable
                                  ? 'Return Allowed'
                                  : 'Allow Return'}
                            </button>
                            <div style={{ fontSize: '0.78rem', color: '#F3F1EC', fontWeight: 600 }}>
                              ₹{(unitPrice * qty).toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>
                        {selectedEntries.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {selectedEntries.map(([optName, optVal]) => (
                              <span
                                key={optName}
                                style={{
                                  fontSize: '0.58rem',
                                  padding: '2px 8px',
                                  border: `1px solid rgba(197,168,128,0.35)`,
                                  color: ADMIN_CHAMPAGNE,
                                  backgroundColor: 'rgba(197,168,128,0.08)',
                                  borderRadius: 2,
                                }}
                              >
                                {optName}: {optVal}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.engraving && (
                          <div style={{ fontSize: '0.64rem', color: '#C9C5BC', marginTop: 6, fontStyle: 'italic' }}>
                            Gift Note: "{item.engraving}"
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Razorpay Payment & Transactions */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
                <SectionTitle icon={<CreditCard size={14} />}>Payment &amp; Razorpay Details</SectionTitle>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12, marginTop: 14, marginBottom: 16 }}>
                  <div style={{ backgroundColor: ADMIN_PANEL, padding: 12, border: `1px solid ${ADMIN_BORDER}` }}>
                    <span style={{ fontSize: '0.55rem', color: ADMIN_STONE, textTransform: 'uppercase' }}>Order Status</span>
                    <div style={{ fontSize: '0.82rem', color: order.orderStatus === 'CANCELLED' ? ADMIN_DANGER : ADMIN_CHAMPAGNE, marginTop: 4 }}>
                      {order.orderStatus || 'PENDING_PAYMENT'}
                    </div>
                  </div>
                  <div style={{ backgroundColor: ADMIN_PANEL, padding: 12, border: `1px solid ${ADMIN_BORDER}` }}>
                    <span style={{ fontSize: '0.55rem', color: ADMIN_STONE, textTransform: 'uppercase' }}>Payment Status</span>
                    <div style={{ fontSize: '0.82rem', color: order.paymentStatus === 'CAPTURED' ? ADMIN_SUCCESS : order.paymentStatus === 'REFUNDED' ? '#C5A880' : ADMIN_DANGER, marginTop: 4 }}>
                      {order.paymentStatus || 'PENDING'}
                    </div>
                  </div>
                  <div style={{ backgroundColor: ADMIN_PANEL, padding: 12, border: `1px solid ${ADMIN_BORDER}` }}>
                    <span style={{ fontSize: '0.55rem', color: ADMIN_STONE, textTransform: 'uppercase' }}>Payment Method</span>
                    <div style={{ fontSize: '0.74rem', color: '#F3F1EC', marginTop: 4 }}>
                      {order.paymentMethod || 'RAZORPAY'}
                    </div>
                  </div>
                  <div style={{ backgroundColor: ADMIN_PANEL, padding: 12, border: `1px solid ${ADMIN_BORDER}` }}>
                    <span style={{ fontSize: '0.55rem', color: ADMIN_STONE, textTransform: 'uppercase' }}>Razorpay Order ID</span>
                    <div style={{ fontSize: '0.68rem', color: '#F3F1EC', marginTop: 4, wordBreak: 'break-all' }}>
                      {order.razorpayOrderId || '—'}
                    </div>
                  </div>
                  <div style={{ backgroundColor: ADMIN_PANEL, padding: 12, border: `1px solid ${ADMIN_BORDER}` }}>
                    <span style={{ fontSize: '0.55rem', color: ADMIN_STONE, textTransform: 'uppercase' }}>Razorpay Payment ID</span>
                    <div style={{ fontSize: '0.68rem', color: '#F3F1EC', marginTop: 4, wordBreak: 'break-all' }}>
                      {order.razorpayPaymentId || order.refundId || '—'}
                    </div>
                  </div>
                </div>

                {Array.isArray(order.transactions) && order.transactions.length > 0 && (
                  <div className="mb-4">
                    <p style={{ fontSize: '0.58rem', color: ADMIN_STONE, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 8 }}>
                      Transaction Audit Log
                    </p>
                    <div className="space-y-1.5">
                      {order.transactions.map((tx) => (
                        <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2" style={{ backgroundColor: ADMIN_PANEL, border: `1px solid ${ADMIN_BORDER}`, fontSize: '0.62rem' }}>
                          <span style={{ color: tx.status === 'CAPTURED' ? ADMIN_SUCCESS : tx.status === 'FAILED' ? ADMIN_DANGER : ADMIN_CHAMPAGNE }}>
                            {tx.status}
                          </span>
                          <span style={{ color: '#F3F1EC' }}>{tx.razorpayPaymentId || tx.razorpayOrderId || '—'}</span>
                          <span style={{ color: ADMIN_STONE }}>
                            {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                          </span>
                          {tx.errorDescription && (
                            <span style={{ color: ADMIN_DANGER, width: '100%' }}>{tx.errorDescription}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {order.cancellationReason && (
                  <div style={{ padding: '8px 12px', backgroundColor: 'rgba(232,106,106,0.1)', border: '1px solid rgba(232,106,106,0.3)', marginBottom: 14, fontSize: '0.65rem', color: ADMIN_DANGER }}>
                    Cancellation Reason: {order.cancellationReason}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {order.paymentStatus === 'CAPTURED' && (
                    <button onClick={handleRefund} style={{ ...btnSecondaryStyle, padding: '8px 14px', fontSize: '0.62rem', borderColor: '#C5A880', color: '#C5A880' }}>
                      Issue Refund via Razorpay
                    </button>
                  )}
                  {order.orderStatus !== 'CANCELLED' ? (
                    <button onClick={handleCancel} style={{ ...btnSecondaryStyle, padding: '8px 14px', fontSize: '0.62rem', borderColor: ADMIN_DANGER, color: ADMIN_DANGER }}>
                      Cancel Order
                    </button>
                  ) : (
                    <button
                      onClick={handleDeleteOrder}
                      style={{
                        ...btnPrimaryStyle,
                        padding: '8px 14px',
                        fontSize: '0.62rem',
                        backgroundColor: ADMIN_DANGER,
                        color: '#FFFFFF',
                      }}
                    >
                      <Trash2 size={12} /> Delete Cancelled Order
                    </button>
                  )}
                </div>
              </div>

              {/* Fulfillment Stage & Tracking Number */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
                <SectionTitle icon={<Truck size={14} />}>Fulfillment &amp; Tracking</SectionTitle>
                <div className="flex flex-wrap gap-2 mt-4 mb-4">
                  <input
                    style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                    value={trackingDraft}
                    onChange={(e) => setTrackingDraft(e.target.value)}
                    placeholder="Enter courier tracking number (e.g. DHL / Delhivery / BlueDart AWB)..."
                  />
                  <button style={btnPrimaryStyle} onClick={handleSaveTracking}>
                    <Save size={12} /> Save Tracking
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {STAGE_ORDER.map((stage) => {
                    const currentLower = String(order.currentStage || '').toLowerCase();
                    const isCurrent = currentLower === stage;
                    return (
                      <div key={stage} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '9px 0', borderBottom: `1px solid ${ADMIN_BORDER}` }}>
                        <div style={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, backgroundColor: isCurrent ? ADMIN_CHAMPAGNE : ADMIN_STONE }} />
                        <div style={{ flex: 1, fontSize: '0.68rem', color: isCurrent ? '#F3F1EC' : ADMIN_STONE }}>
                          {STAGE_LABELS[stage].label}
                        </div>
                        <button
                          onClick={() => handleSetStage(stage)}
                          style={{
                            ...btnSecondaryStyle,
                            padding: '4px 10px',
                            fontSize: '0.55rem',
                            backgroundColor: isCurrent ? 'rgba(197,168,128,0.15)' : 'transparent',
                            color: isCurrent ? ADMIN_CHAMPAGNE : ADMIN_STONE,
                            borderColor: isCurrent ? ADMIN_CHAMPAGNE : ADMIN_BORDER,
                          }}
                        >
                          {isCurrent ? 'Current' : 'Set Stage'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Direct Admin-to-Customer Email Composer */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <SectionTitle icon={<Mail size={14} />}>Email Customer Directly</SectionTitle>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: 'Return Option Enabled',
                      subject: `Return Option Enabled for Order ${order.orderNumber} | Heliora`,
                      message: `We have enabled the return option for your order ${order.orderNumber}. You can now visit My Orders on our website to submit a return request, and our delivery partner will contact you within 4 to 5 days.`,
                    },
                    {
                      label: 'Order Shipped',
                      subject: `Your Order ${order.orderNumber} Has Been Shipped | Heliora`,
                      message: `Your order ${order.orderNumber} has been dispatched${trackingDraft ? ` (Tracking: ${trackingDraft})` : ''}. It should reach you shortly. Thank you for shopping with Heliora!`,
                    },
                    {
                      label: 'Delivery Update',
                      subject: `Delivery Update for Order ${order.orderNumber} | Heliora`,
                      message: `Here is a quick update regarding the delivery of your order ${order.orderNumber}. Please reply to this email if you need any assistance.`,
                    },
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setCustomEmailSubject(tpl.subject);
                        setCustomEmailMessage(tpl.message);
                      }}
                      style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.55rem' }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
                <FormField label={`Subject (to ${customerEmail})`}>
                  <input
                    style={inputStyle}
                    value={customEmailSubject}
                    onChange={(e) => setCustomEmailSubject(e.target.value)}
                  />
                </FormField>
                <FormField label="Message">
                  <textarea
                    rows={4}
                    style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
                    value={customEmailMessage}
                    onChange={(e) => setCustomEmailMessage(e.target.value)}
                    placeholder="Type your message or update for the customer and click Send Email..."
                  />
                </FormField>
                <div>
                  <button
                    type="button"
                    style={btnPrimaryStyle}
                    disabled={sendingCustomEmail}
                    onClick={handleSendCustomOrderEmail}
                  >
                    <Send size={12} /> {sendingCustomEmail ? 'Sending...' : 'Send Email to Customer'}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 6: Storefront CMS Manager
// ─────────────────────────────────────────────────────────────
function StorefrontCmsManager() {
  const { cmsSettings, adminUpdateCmsSettings, communityDesigns, adminApproveCommunityDesign, adminFeatureCommunityDesign, adminRemoveCommunityDesign } = useJewelryStore();
  const [draft, setDraft] = useState({ ...cmsSettings });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDraft({ ...cmsSettings });
  }, [cmsSettings]);

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const heroCheck = inspectImageUrl(draft.heroMediaUrl || '');
      if (draft.heroMediaUrl?.trim() && !heroCheck.validFormat) {
        setSaveError(heroCheck.error || 'Please provide a valid hero image URL or upload an image file.');
        return;
      }
      const updated = await adminApi.updateCmsSettings(draft);
      adminUpdateCmsSettings(updated ?? draft);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setSaveError(extractErrorMsg(err, 'Failed to save CMS settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="Storefront CMS" subtitle="Control the homepage, announcement bar, and community carousel in real-time">
        <button style={btnPrimaryStyle} disabled={saving} onClick={handleSave}>
          {saving ? 'Saving...' : saved ? <><CheckCircle size={13} /> Saved!</> : <><Save size={13} /> Save CMS Settings</>}
        </button>
      </PageHeader>

      {saveError && (
        <div
          className="mb-5 p-4 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.72rem' }}
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={16} style={{ color: ADMIN_DANGER, flexShrink: 0 }} />
            <span>{saveError}</span>
          </div>
          <button onClick={() => setSaveError(null)} style={{ background: 'none', border: 'none', color: ADMIN_STONE, cursor: 'pointer' }}>
            <X size={14} />
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Announcement Bar */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<Settings size={14} />}>Top Announcement Bar</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={draft.announcementBarVisible}
                onChange={(e) => setDraft((d) => ({ ...d, announcementBarVisible: e.target.checked }))}
                style={{ accentColor: ADMIN_CHAMPAGNE, width: 14, height: 14 }}
              />
              <span style={{ fontSize: '0.72rem', color: '#F3F1EC' }}>Bar Visible</span>
            </label>
            <FormField label="Announcement Text">
              <input
                style={inputStyle}
                value={draft.announcementBarText}
                onChange={(e) => setDraft((d) => ({ ...d, announcementBarText: e.target.value }))}
                placeholder="SHOP THE SIZING KIT | ONLY ₹19 + FREE SHIPPING"
              />
            </FormField>
            <FormField label="Sizing Kit Price (₹)">
              <input
                type="number"
                style={{ ...inputStyle, width: 120 }}
                value={draft.sizingKitPrice}
                onChange={(e) => setDraft((d) => ({ ...d, sizingKitPrice: Number(e.target.value) }))}
              />
            </FormField>
            <div style={{ backgroundColor: '#141413', border: `1px solid ${ADMIN_BORDER}`, padding: '8px 16px', textAlign: 'center', fontSize: '0.65rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: '#F3F1EC', fontFamily: 'var(--font-mono)' }}>
              Preview: {draft.announcementBarText}
            </div>
          </div>
        </div>

        {/* Hero Banner */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<Eye size={14} />}>Homepage Hero Banner</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
            <FormField label="Hero Headline (use \\n for line breaks)">
              <input
                style={inputStyle}
                value={draft.heroHeadline}
                onChange={(e) => setDraft((d) => ({ ...d, heroHeadline: e.target.value }))}
                placeholder="Helioraelan"
              />
            </FormField>
            <FormField label="Hero Subheadline">
              <textarea
                rows={2}
                style={{ ...inputStyle, resize: 'vertical' }}
                value={draft.heroSubheadline}
                onChange={(e) => setDraft((d) => ({ ...d, heroSubheadline: e.target.value }))}
                placeholder="Made with Art, Worn with Grace."
              />
            </FormField>
            <ImageUrlFieldWithPreview
              label="Homepage Hero Image (Upload a file or paste an Image / Video URL)"
              value={draft.heroMediaUrl}
              onChange={(nextVal) => setDraft((d) => ({ ...d, heroMediaUrl: nextVal }))}
              placeholder="https://... or click Upload Image"
            />
            <div
              className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-6 items-center"
              style={{ backgroundColor: '#0D0C0B', border: `1px solid ${ADMIN_BORDER}`, padding: '24px' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
                <div style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, letterSpacing: '0.15em', textTransform: 'uppercase' }}>
                  Live Hero Preview
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '2.2rem', color: '#F3F1EC', fontWeight: 300, lineHeight: 1.1, whiteSpace: 'pre-line' }}>
                  {draft.heroHeadline || 'Helioraelan'}
                </div>
                <div style={{ fontSize: '0.78rem', color: ADMIN_STONE, maxWidth: 400, lineHeight: 1.6 }}>
                  {draft.heroSubheadline || 'Made with Art, Worn with Grace.'}
                </div>
              </div>
              <div
                className="w-full aspect-square flex items-center justify-center overflow-hidden"
                style={{ border: `1px solid rgba(197,168,128,0.28)`, backgroundColor: 'rgba(197,168,128,0.05)' }}
              >
                {draft.heroMediaUrl?.trim() ? (
                  /\.(mp4|webm|ogg)(\?.*)?$/i.test(draft.heroMediaUrl.trim()) ? (
                    <video
                      src={resolveImageUrl(draft.heroMediaUrl)}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={resolveImageUrl(draft.heroMediaUrl)}
                      alt={draft.heroHeadline || 'Hero preview'}
                      className="w-full h-full object-cover"
                    />
                  )
                ) : (
                  <div className="text-center px-4" style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>
                    Default Heliora ring visual (upload an image to replace)
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Community Designs Curation */}
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
          <SectionTitle icon={<Users size={14} />}>Community Design Curation — "Authored By You"</SectionTitle>
          <p style={{ fontSize: '0.65rem', color: ADMIN_STONE, marginTop: 8, marginBottom: 20, lineHeight: 1.6 }}>
            Approve, feature, or remove user-configured designs from the Homepage carousel.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {communityDesigns.map((design) => (
              <div
                key={design.id}
                className="flex flex-wrap items-center gap-4 p-3"
                style={{
                  backgroundColor: ADMIN_PANEL,
                  border: `1px solid ${ADMIN_BORDER}`,
                  borderRadius: 2,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    backgroundColor: design.accentColor,
                    borderRadius: '50%',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Gem size={14} style={{ color: '#fff' }} />
                </div>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <div style={{ fontSize: '0.72rem', color: '#F3F1EC', marginBottom: 2 }}>{design.authorHandle}</div>
                  <div style={{ fontSize: '0.58rem', color: ADMIN_STONE, fontFamily: 'var(--font-mono)' }}>{design.sku}</div>
                  <div style={{ fontSize: '0.6rem', color: ADMIN_STONE, marginTop: 2 }}>{design.description}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(design as any).featured && <span style={{ fontSize: '0.55rem', padding: '2px 6px', border: `1px solid ${ADMIN_CHAMPAGNE}`, color: ADMIN_CHAMPAGNE, borderRadius: 2 }}>FEATURED</span>}
                  {(design as any).approved && <span style={{ fontSize: '0.55rem', padding: '2px 6px', border: `1px solid ${ADMIN_SUCCESS}`, color: ADMIN_SUCCESS, borderRadius: 2 }}>APPROVED</span>}
                  <ActionIconBtn icon={<CheckCircle size={12} />} title="Approve" onClick={() => adminApproveCommunityDesign(design.id)} />
                  <ActionIconBtn icon={<Star size={12} />} title="Feature" onClick={() => adminFeatureCommunityDesign(design.id)} />
                  <ActionIconBtn icon={<Trash2 size={12} />} title="Remove" onClick={() => adminRemoveCommunityDesign(design.id)} danger />
                </div>
                <div style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>{design.likes.toLocaleString()} ♥</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Shared sub-components
// ─────────────────────────────────────────────────────────────
function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 mb-7 pb-5 border-b" style={{ borderColor: ADMIN_BORDER }}>
      <div>
        <div style={{ fontSize: '0.6rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: ADMIN_STONE, marginBottom: 4 }}>Admin Console</div>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '2.2rem', color: '#F3F1EC', fontWeight: 300, margin: 0 }}>{title}</h1>
        <p style={{ fontSize: '0.68rem', color: ADMIN_STONE, marginTop: 4 }}>{subtitle}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
      <span style={{ color: ADMIN_CHAMPAGNE }}>{icon}</span>
      <span style={{ fontSize: '0.65rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>{children}</span>
    </div>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_CHAMPAGNE, marginBottom: 14, paddingBottom: 8, borderBottom: `1px solid ${ADMIN_BORDER}` }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</div>
    </div>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      {children}
    </div>
  );
}

function CheckboxGroup<T extends string>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: { value: T; label: string }[];
  selected: string[];
  onToggle: (v: T) => void;
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {options.map((opt) => (
          <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', padding: '4px 10px', border: `1px solid ${selected.includes(opt.value) ? ADMIN_CHAMPAGNE : ADMIN_BORDER}`, backgroundColor: selected.includes(opt.value) ? 'rgba(197,168,128,0.12)' : 'transparent', borderRadius: 2 }}>
            <input
              type="checkbox"
              checked={selected.includes(opt.value)}
              onChange={() => onToggle(opt.value)}
              style={{ accentColor: ADMIN_CHAMPAGNE }}
            />
            <span style={{ fontSize: '0.62rem', color: selected.includes(opt.value) ? ADMIN_CHAMPAGNE : ADMIN_STONE }}>{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function ActionIconBtn({ icon, title, onClick, danger }: { icon: React.ReactNode; title: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        background: 'none',
        border: `1px solid ${danger ? 'rgba(204,34,68,0.3)' : ADMIN_BORDER}`,
        color: danger ? ADMIN_DANGER : ADMIN_STONE,
        padding: '4px 6px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.15s',
        borderRadius: 2,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = danger ? ADMIN_DANGER : ADMIN_CHAMPAGNE;
        e.currentTarget.style.color = danger ? ADMIN_DANGER : ADMIN_CHAMPAGNE;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = danger ? 'rgba(204,34,68,0.3)' : ADMIN_BORDER;
        e.currentTarget.style.color = danger ? ADMIN_DANGER : ADMIN_STONE;
      }}
    >
      {icon}
    </button>
  );
}

function StagePill({ stage, large }: { stage: OrderStage; large?: boolean }) {
  const stageColors: Partial<Record<OrderStage, string>> = {
    specs_locked: '#6AC8E8',
    cad_approval: '#E8B86A',
    metal_casting: '#C5A880',
    stone_selection: '#8AC88A',
    master_setting: '#C5A880',
    hand_polishing: '#C5A880',
    quality_control: '#8AC88A',
    dispatched: ADMIN_SUCCESS,
  };
  const color = stageColors[stage] ?? ADMIN_STONE;
  return (
    <span style={{
      fontSize: large ? '0.6rem' : '0.55rem',
      padding: large ? '4px 10px' : '2px 6px',
      border: `1px solid ${color}40`,
      color,
      fontFamily: 'var(--font-mono)',
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      display: 'inline-block',
      marginTop: 2,
      borderRadius: 2,
    }}>
      {stage.replace(/_/g, ' ')}
    </span>
  );
}

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(13,12,11,0.8)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

function AdminProductThumb({ product }: { product: JewelryProduct }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgUrl = resolveImageUrl(getPrimaryProductImage(product));

  return (
    <div
      className="w-9 h-9 rounded-sm flex-shrink-0 overflow-hidden flex items-center justify-center"
      style={{
        backgroundColor: (product.imagePlaceholderColor || '#C5A880') + '26',
        border: `1px solid ${ADMIN_BORDER}`,
      }}
    >
      {imgUrl && failedUrl !== imgUrl ? (
        <img
          src={imgUrl}
          alt={product.name}
          onError={() => setFailedUrl(imgUrl)}
          className="w-full h-full object-contain bg-white"
        />
      ) : (
        <div
          className="w-3.5 h-3.5 rounded-full"
          style={{ backgroundColor: product.imagePlaceholderColor || '#C5A880' }}
        />
      )}
    </div>
  );
}

function ImageUrlFieldWithPreview({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const trimmed = value.trim();
  const displayUrl = resolveImageUrl(trimmed);
  const isVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(displayUrl);
  const check = inspectImageUrl(trimmed);
  const [statusForUrl, setStatusForUrl] = useState<{ url: string; status: 'loaded' | 'error' } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const imgState: 'idle' | 'loading' | 'loaded' | 'error' =
    !trimmed || !check.validFormat || isVideo
      ? 'idle'
      : statusForUrl?.url === displayUrl
        ? statusForUrl.status
        : 'loading';

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const uploaded = await adminApi.uploadImage(file);
      onChange(uploaded.url);
    } catch (err) {
      setUploadError(extractErrorMsg(err, 'Failed to upload image.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <div className="flex flex-wrap gap-2 items-center">
        <input
          style={{ ...inputStyle, flex: 1, minWidth: 180 }}
          value={value}
          onChange={(e) => {
            setUploadError(null);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={handleFileSelected}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          style={{ ...btnPrimaryStyle, padding: '7px 12px', fontSize: '0.58rem' }}
          title="Upload image from computer"
        >
          <Upload size={11} />
          {uploading ? 'Uploading...' : 'Upload Image'}
        </button>
        {trimmed && (
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              onChange('');
            }}
            style={{ ...btnSecondaryStyle, padding: '7px 10px', fontSize: '0.58rem' }}
            title="Clear image URL"
          >
            Clear
          </button>
        )}
      </div>

      {uploadError && (
        <div className="mt-2 flex items-center gap-1.5" style={{ fontSize: '0.62rem', color: ADMIN_DANGER }}>
          <AlertCircle size={12} />
          <span>{uploadError}</span>
        </div>
      )}

      {!check.validFormat && check.error && (
        <div className="mt-2 flex items-center gap-1.5" style={{ fontSize: '0.62rem', color: ADMIN_DANGER }}>
          <AlertCircle size={12} />
          <span>{check.error}</span>
        </div>
      )}

      {check.validFormat && check.warning && (
        <div className="mt-2 flex items-center gap-1.5" style={{ fontSize: '0.62rem', color: '#E8B86A' }}>
          <AlertCircle size={12} />
          <span>{check.warning}</span>
        </div>
      )}

      {trimmed && check.validFormat && !isVideo && (
        <div
          className="mt-2 p-2.5 flex items-center gap-3"
          style={{
            backgroundColor: ADMIN_PANEL,
            border: `1px solid ${imgState === 'error' ? ADMIN_DANGER : ADMIN_BORDER}`,
            borderRadius: 2,
          }}
        >
          <div
            className="w-16 h-16 flex-shrink-0 overflow-hidden flex items-center justify-center"
            style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: `1px solid ${ADMIN_BORDER}` }}
          >
            {imgState === 'error' ? (
              <AlertCircle size={20} style={{ color: ADMIN_DANGER }} />
            ) : (
              <img
                src={displayUrl}
                alt="Preview"
                onLoad={() => setStatusForUrl({ url: displayUrl, status: 'loaded' })}
                onError={() => setStatusForUrl({ url: displayUrl, status: 'error' })}
                className="w-full h-full object-contain bg-white"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {imgState === 'loading' && (
              <div style={{ fontSize: '0.62rem', color: ADMIN_STONE }}>Loading image preview...</div>
            )}
            {imgState === 'loaded' && (
              <div style={{ fontSize: '0.62rem', color: ADMIN_SUCCESS }}>
                Preview loaded · Ready to display on storefront
              </div>
            )}
            {imgState === 'error' && (
              <div style={{ fontSize: '0.62rem', color: ADMIN_DANGER, lineHeight: 1.45 }}>
                Could not load image from this URL. Upload an image file or verify it is a direct, publicly accessible HTTPS link.
              </div>
            )}
            <div className="break-all mt-1" style={{ fontSize: '0.56rem', color: ADMIN_STONE }}>
              {trimmed.startsWith('data:') ? 'Local uploaded image (saved in browser offline mode)' : trimmed}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CustomOptionsEditor({
  options,
  onChange,
}: {
  options: ProductOption[];
  onChange: (next: ProductOption[]) => void;
}) {
  const [choiceInputs, setChoiceInputs] = useState<Record<string, string>>({});

  const addOption = (preset?: Partial<ProductOption>) => {
    const id = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextOpt: ProductOption = {
      id,
      name: preset?.name ?? '',
      type: preset?.type ?? 'dropdown',
      choices: preset?.choices ?? [],
      required: preset?.required ?? false,
      placeholder: preset?.placeholder ?? '',
    };
    onChange([...options, nextOpt]);
    if (nextOpt.choices && nextOpt.choices.length > 0) {
      setChoiceInputs((prev) => ({ ...prev, [id]: nextOpt.choices!.join(', ') }));
    }
  };

  const updateOpt = (id: string, patch: Partial<ProductOption>) => {
    onChange(options.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const removeOpt = (id: string) => {
    onChange(options.filter((o) => o.id !== id));
  };

  const moveOpt = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= options.length) return;
    const copy = [...options];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange(copy);
  };

  return (
    <div className="space-y-3">
      {options.map((opt, idx) => {
        const rawChoices =
          choiceInputs[opt.id] !== undefined ? choiceInputs[opt.id] : (opt.choices ?? []).join(', ');
        const isChoiceType = opt.type === 'dropdown' || opt.type === 'pills';

        return (
          <div
            key={opt.id}
            style={{
              backgroundColor: ADMIN_PANEL,
              border: `1px solid ${ADMIN_BORDER}`,
              padding: 14,
              borderRadius: 2,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5" style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                <ListChecks size={12} /> Option {idx + 1}
              </span>
              <div className="flex items-center gap-1">
                <ActionIconBtn icon={<ChevronUp size={12} />} title="Move up" onClick={() => moveOpt(idx, -1)} />
                <ActionIconBtn icon={<ChevronDown size={12} />} title="Move down" onClick={() => moveOpt(idx, 1)} />
                <ActionIconBtn icon={<Trash2 size={12} />} title="Remove option" onClick={() => removeOpt(opt.id)} danger />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label style={labelStyle}>Option Name *</label>
                <input
                  style={inputStyle}
                  value={opt.name}
                  onChange={(e) => updateOpt(opt.id, { name: e.target.value })}
                  placeholder="e.g. Color, Strap Style, Bracelet Length"
                />
              </div>
              <div>
                <label style={labelStyle}>Input Type</label>
                <select
                  style={selectStyle}
                  value={opt.type}
                  onChange={(e) => updateOpt(opt.id, { type: e.target.value as ProductOptionInputType })}
                >
                  <option value="dropdown">Dropdown (Select)</option>
                  <option value="pills">Choice Buttons</option>
                  <option value="text">Text Input</option>
                </select>
              </div>
            </div>

            {isChoiceType ? (
              <div>
                <label style={labelStyle}>Choices (comma-separated) *</label>
                <input
                  style={inputStyle}
                  value={rawChoices}
                  onChange={(e) => {
                    const text = e.target.value;
                    setChoiceInputs((prev) => ({ ...prev, [opt.id]: text }));
                    const parsed = text
                      .split(',')
                      .map((c) => c.trim())
                      .filter(Boolean);
                    updateOpt(opt.id, { choices: parsed });
                  }}
                  placeholder="e.g. Ivory, Sage Green, Espresso"
                />
                {(opt.choices ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {opt.choices!.map((choice, cIdx) => (
                      <span
                        key={`${choice}-${cIdx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5"
                        style={{
                          fontSize: '0.58rem',
                          border: `1px solid rgba(197,168,128,0.35)`,
                          color: ADMIN_CHAMPAGNE,
                          backgroundColor: 'rgba(197,168,128,0.08)',
                          borderRadius: 2,
                        }}
                      >
                        {choice}
                        <button
                          type="button"
                          onClick={() => {
                            const nextChoices = (opt.choices ?? []).filter((_, i) => i !== cIdx);
                            setChoiceInputs((prev) => ({ ...prev, [opt.id]: nextChoices.join(', ') }));
                            updateOpt(opt.id, { choices: nextChoices });
                          }}
                          style={{ background: 'none', border: 'none', color: ADMIN_STONE, cursor: 'pointer', padding: 0, lineHeight: 1 }}
                          aria-label={`Remove choice ${choice}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label style={labelStyle}>Input Placeholder (optional)</label>
                <input
                  style={inputStyle}
                  value={opt.placeholder ?? ''}
                  onChange={(e) => updateOpt(opt.id, { placeholder: e.target.value })}
                  placeholder="e.g. Enter custom monogram or wrist measurement..."
                />
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={opt.required}
                onChange={(e) => updateOpt(opt.id, { required: e.target.checked })}
                style={{ accentColor: ADMIN_CHAMPAGNE }}
              />
              <span style={{ fontSize: '0.64rem', color: '#F3F1EC' }}>
                Required — customer must fill/select before adding to bag
              </span>
            </label>
          </div>
        );
      })}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => addOption()}
          style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem' }}
        >
          <Plus size={11} /> Add Customer Option
        </button>
        <button
          type="button"
          onClick={() => addOption({ name: 'Color', type: 'dropdown', choices: ['Ivory', 'Espresso', 'Sage'], required: true })}
          style={{ ...btnSecondaryStyle, padding: '6px 10px', fontSize: '0.55rem', opacity: 0.85 }}
        >
          + Preset: Color
        </button>
        <button
          type="button"
          onClick={() => addOption({ name: 'Size', type: 'pills', choices: ['Small', 'Medium', 'Large'], required: true })}
          style={{ ...btnSecondaryStyle, padding: '6px 10px', fontSize: '0.55rem', opacity: 0.85 }}
        >
          + Preset: Size
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module: Custom Handmade Order Requests
// ─────────────────────────────────────────────────────────────
const CUSTOM_STATUS_COLORS: Record<CustomOrderStatus, string> = {
  NEW: '#E8B86A',
  QUOTED: '#6BB0E8',
  IN_PROGRESS: '#C49B66',
  COMPLETED: ADMIN_SUCCESS,
  CANCELLED: ADMIN_DANGER,
};

function CustomOrdersManager({
  requests,
  loading,
  onRefresh,
  onUpdated,
  onDeleted,
}: {
  requests: CustomOrderRequest[];
  loading: boolean;
  onRefresh: () => void;
  onUpdated: (updated: CustomOrderRequest) => void;
  onDeleted: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(requests[0]?.id ?? null);
  const [statusDraft, setStatusDraft] = useState<CustomOrderStatus>('NEW');
  const [quoteDraft, setQuoteDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && requests.length > 0) setSelectedId(requests[0].id);
  }, [requests, selectedId]);

  const selected = requests.find((r) => r.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    setStatusDraft(selected.status);
    setQuoteDraft(selected.quotedPrice !== null && selected.quotedPrice !== undefined ? String(selected.quotedPrice) : '');
    setNotesDraft(selected.adminNotes || '');
    setFeedback(null);
    setErrorMsg(null);
  }, [selected?.id, selected?.status, selected?.quotedPrice, selected?.adminNotes]);

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const parsedQuote = quoteDraft.trim() === '' ? null : Number(quoteDraft);
      const updated = await adminApi.updateCustomOrder(selected.id, {
        status: statusDraft,
        quotedPrice: parsedQuote !== null && Number.isFinite(parsedQuote) ? parsedQuote : null,
        adminNotes: notesDraft.trim() || null,
      });
      onUpdated(updated);
      setFeedback('✓ Saved custom order updates');
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setErrorMsg(extractErrorMsg(err, 'Failed to update custom order request.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    if (!window.confirm(`Delete custom order request ${selected.requestNumber}?`)) return;
    try {
      await adminApi.deleteCustomOrder(selected.id);
      onDeleted(selected.id);
      setSelectedId(null);
    } catch (err) {
      setErrorMsg(extractErrorMsg(err, 'Failed to delete request.'));
    }
  };

  const buildReplyWaHref = (req: CustomOrderRequest) => {
    const raw = String(req.phone || '').replace(/\D/g, '');
    const digits = raw.length === 10 && /^[6-9]/.test(raw) ? `91${raw}` : raw.length === 11 && raw.startsWith('0') ? `91${raw.slice(1)}` : raw;
    if (digits.length < 10) return null;
    const msg = [
      `Hello ${req.name}!`,
      '',
      `Thank you for your custom order request *${req.requestNumber}* with Heliora (${req.category}, Qty: ${req.quantity}).`,
      ...(quoteDraft.trim() ? [`Estimated Quote: *₹${Number(quoteDraft).toLocaleString('en-IN')}*`] : []),
      '',
      'Please let us know your preferred colors/details or share any reference photos here.',
      '— Team Heliora',
    ].join('\n');
    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div>
      <PageHeader
        title="Custom Orders"
        subtitle="Customer requests for custom clothing, crochet, bracelets, ornaments, jewelry & gift hampers"
      >
        <button style={btnSecondaryStyle} onClick={onRefresh} disabled={loading}>
          <RefreshCw size={12} /> {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </PageHeader>

      {errorMsg && (
        <div
          className="mb-4 p-3 flex items-center gap-2"
          style={{ backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#F3F1EC', fontSize: '0.7rem' }}
        >
          <AlertCircle size={14} style={{ color: ADMIN_DANGER }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {requests.length === 0 ? (
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 48, textAlign: 'center', color: ADMIN_STONE, fontSize: '0.76rem' }}>
          No custom order requests yet. When customers submit the form on <code style={{ color: ADMIN_CHAMPAGNE }}>/bespoke</code>, they will appear here automatically and notify <strong>Helioraelan.pvt.ltd@gmail.com</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
          {/* Request List */}
          <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, overflow: 'hidden', maxHeight: '78vh', overflowY: 'auto' }}>
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${ADMIN_BORDER}`, fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>
              {requests.length} {requests.length === 1 ? 'Request' : 'Requests'}
            </div>
            {requests.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedId(r.id)}
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  background: selectedId === r.id ? 'rgba(197,168,128,0.1)' : 'transparent',
                  border: 'none',
                  borderBottom: `1px solid ${ADMIN_BORDER}`,
                  borderLeft: selectedId === r.id ? `2px solid ${ADMIN_CHAMPAGNE}` : '2px solid transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span style={{ fontSize: '0.72rem', color: '#F3F1EC' }}>{r.requestNumber}</span>
                  <span
                    style={{
                      fontSize: '0.52rem',
                      padding: '1px 6px',
                      border: `1px solid ${CUSTOM_STATUS_COLORS[r.status] || ADMIN_STONE}`,
                      color: CUSTOM_STATUS_COLORS[r.status] || ADMIN_STONE,
                    }}
                  >
                    {r.status}
                  </span>
                </div>
                <div className="truncate" style={{ fontSize: '0.66rem', color: '#C9C5BC' }}>{r.name}</div>
                <div className="truncate" style={{ fontSize: '0.58rem', color: ADMIN_STONE, marginTop: 2 }}>
                  {r.category} · Qty {r.quantity}
                </div>
              </button>
            ))}
          </div>

          {/* Detail Panel */}
          {selected ? (
            <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', color: '#F3F1EC' }}>
                    {selected.requestNumber}
                  </div>
                  <div style={{ fontSize: '0.64rem', color: ADMIN_STONE }}>
                    Submitted {new Date(selected.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const waHref = buildReplyWaHref(selected);
                    return waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem', borderColor: '#25D366', color: '#25D366', textDecoration: 'none' }}
                      >
                        <MessageCircle size={11} /> Reply on WhatsApp
                      </a>
                    ) : null;
                  })()}
                  <a
                    href={`mailto:${selected.email}?subject=${encodeURIComponent(`Regarding your Heliora Custom Order ${selected.requestNumber}`)}`}
                    style={{ ...btnSecondaryStyle, padding: '6px 12px', fontSize: '0.58rem', borderColor: ADMIN_CHAMPAGNE, color: ADMIN_CHAMPAGNE, textDecoration: 'none' }}
                  >
                    <Mail size={11} /> Reply via Email
                  </a>
                  <button
                    onClick={handleDelete}
                    style={{ ...btnSecondaryStyle, padding: '6px 10px', fontSize: '0.58rem', borderColor: ADMIN_DANGER, color: ADMIN_DANGER }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4" style={{ backgroundColor: ADMIN_PANEL, border: `1px solid ${ADMIN_BORDER}` }}>
                <div>
                  <div style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>Customer</div>
                  <div style={{ fontSize: '0.78rem', color: '#F3F1EC', fontWeight: 600 }}>{selected.name}</div>
                  <div style={{ fontSize: '0.68rem', color: '#C9C5BC', marginTop: 2 }}>{selected.email}</div>
                  <div style={{ fontSize: '0.68rem', color: '#C9C5BC', marginTop: 2 }}>{selected.phone || 'Phone not provided'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>Order Specs</div>
                  <div style={{ fontSize: '0.7rem', color: '#F3F1EC' }}>Category: <strong>{selected.category}</strong></div>
                  <div style={{ fontSize: '0.7rem', color: '#F3F1EC', marginTop: 2 }}>Quantity: <strong>{selected.quantity}</strong></div>
                  <div style={{ fontSize: '0.7rem', color: '#F3F1EC', marginTop: 2 }}>Budget: <strong>{selected.budget}</strong></div>
                  <div style={{ fontSize: '0.7rem', color: '#F3F1EC', marginTop: 2 }}>Timeline: <strong>{selected.timeline}</strong></div>
                </div>
              </div>

              <div className="p-4" style={{ backgroundColor: ADMIN_PANEL, borderLeft: `3px solid ${ADMIN_CHAMPAGNE}` }}>
                <div style={{ fontSize: '0.58rem', color: ADMIN_CHAMPAGNE, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>Customer Description</div>
                <div style={{ fontSize: '0.76rem', color: '#F3F1EC', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selected.details}</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Status">
                  <select
                    style={selectStyle}
                    value={statusDraft}
                    onChange={(e) => setStatusDraft(e.target.value as CustomOrderStatus)}
                  >
                    {(['NEW', 'QUOTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as CustomOrderStatus[]).map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Quoted Price (₹ INR)">
                  <input
                    type="number"
                    min={0}
                    style={inputStyle}
                    value={quoteDraft}
                    onChange={(e) => setQuoteDraft(e.target.value)}
                    placeholder="e.g. 1299"
                  />
                </FormField>
              </div>

              <FormField label="Internal Admin Notes">
                <textarea
                  rows={3}
                  style={{ ...inputStyle, resize: 'vertical' }}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Quote details, colors confirmed, dispatch notes..."
                />
              </FormField>

              <div className="flex items-center gap-3 flex-wrap">
                <button style={btnPrimaryStyle} onClick={handleSave} disabled={saving}>
                  <Save size={12} /> {saving ? 'Saving...' : 'Save Updates'}
                </button>
                {feedback && <span style={{ fontSize: '0.68rem', color: ADMIN_SUCCESS }}>{feedback}</span>}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Module 8: Returns Manager & Update Email Composer
// ─────────────────────────────────────────────────────────────
const RETURN_STATUS_OPTIONS: ReturnStatus[] = [
  'CONFIRMED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'RECEIVED',
  'REFUNDED',
  'REJECTED',
];

const RETURN_STATUS_META: Record<ReturnStatus, { label: string; color: string }> = {
  REQUESTED: { label: 'Requested', color: ADMIN_CHAMPAGNE },
  CONFIRMED: { label: 'Confirmed', color: '#68D391' },
  PICKUP_SCHEDULED: { label: 'Pickup Scheduled', color: '#6AC8E8' },
  PICKED_UP: { label: 'Picked Up', color: '#E8B86A' },
  RECEIVED: { label: 'Received', color: '#B794F4' },
  REFUNDED: { label: 'Refunded', color: ADMIN_SUCCESS },
  REJECTED: { label: 'Declined', color: ADMIN_DANGER },
};

function buildReturnTemplate(ret: ReturnRequest, status: ReturnStatus): { subject: string; message: string } {
  const ref = ret.returnNumber;
  const ord = ret.orderNumber || '';
  switch (status) {
    case 'CONFIRMED':
      return {
        subject: `Return Confirmed: ${ref} — Pickup Partner Will Contact You in 4–5 Days | Heliora`,
        message: `Your return request ${ref} for order ${ord} has been confirmed. Our delivery partner will contact you in the next 4 to 5 days to arrange pickup. Please keep the item(s) unused and securely packed in their original packaging.`,
      };
    case 'PICKUP_SCHEDULED':
      return {
        subject: `Return Update: ${ref} — Pickup Scheduled | Heliora`,
        message: `Good news! Pickup for your return request ${ref} (Order ${ord}) has been scheduled. Our delivery partner will reach out to you on your registered phone number before arriving. Please keep the package ready for handover.`,
      };
    case 'PICKED_UP':
      return {
        subject: `Return Update: ${ref} — Item Picked Up | Heliora`,
        message: `Your return package for ${ref} (Order ${ord}) has been picked up by our delivery partner and is on its way back to our studio. We will notify you once it is received and inspected.`,
      };
    case 'RECEIVED':
      return {
        subject: `Return Update: ${ref} — Received at Studio | Heliora`,
        message: `We have received your returned item(s) for ${ref} (Order ${ord}) at our studio. Our team is currently inspecting the package and will update you on your refund shortly.`,
      };
    case 'REFUNDED':
      return {
        subject: `Return Update: ${ref} — Refund Processed | Heliora`,
        message: `Your return ${ref} (Order ${ord}) is complete and your refund has been processed. It should reflect in your original payment method within 5 to 7 business days.`,
      };
    case 'REJECTED':
      return {
        subject: `Return Update: ${ref} — Update Regarding Your Return | Heliora`,
        message: `We reviewed your return request ${ref} for order ${ord}. Unfortunately, we are unable to approve this return at this time. Please reply to this email if you have any questions.`,
      };
    default:
      return {
        subject: `Return Update: ${ref} | Heliora`,
        message: `Here is an update regarding your return request ${ref} for order ${ord}.`,
      };
  }
}

function ReturnsManager({
  returns,
  loading,
  onRefresh,
  onReturnUpdated,
}: {
  returns: ReturnRequest[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onReturnUpdated: (updated: ReturnRequest) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(returns[0]?.id ?? null);
  const [statusDraft, setStatusDraft] = useState<ReturnStatus>('CONFIRMED');
  const [adminNotesDraft, setAdminNotesDraft] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && returns.length > 0) setSelectedId(returns[0].id);
  }, [returns, selectedId]);

  const current = returns.find((r) => r.id === selectedId) ?? null;

  useEffect(() => {
    if (!current) return;
    setStatusDraft(current.status);
    setAdminNotesDraft(current.adminNotes || '');
    const tpl = buildReturnTemplate(current, current.status);
    setEmailSubject(tpl.subject);
    setEmailMessage(tpl.message);
    setFeedback(null);
    setErrorMsg(null);
  }, [current?.id]);

  const applyTemplate = (status: ReturnStatus) => {
    if (!current) return;
    setStatusDraft(status);
    const tpl = buildReturnTemplate(current, status);
    setEmailSubject(tpl.subject);
    setEmailMessage(tpl.message);
  };

  const handleSaveStatus = async () => {
    if (!current) return;
    setSavingStatus(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await adminApi.updateReturn(current.id, {
        status: statusDraft,
        adminNotes: adminNotesDraft.trim() || null,
      });
      onReturnUpdated(res.returnRequest);
      setFeedback('✓ Return status & notes saved');
    } catch (err) {
      setErrorMsg(extractErrorMsg(err, 'Could not update return request.'));
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSendUpdateEmail = async () => {
    if (!current) return;
    if (!emailSubject.trim() || !emailMessage.trim()) {
      setErrorMsg('Please enter both an email subject and message.');
      return;
    }
    setSendingEmail(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await adminApi.sendReturnEmail(current.id, {
        status: statusDraft,
        adminNotes: adminNotesDraft.trim() || null,
        subject: emailSubject.trim(),
        message: emailMessage.trim(),
      });
      onReturnUpdated(res.returnRequest);
      setFeedback(`✓ Update email sent to ${res.emailNotification?.recipient || 'customer'}`);
    } catch (err) {
      setErrorMsg(extractErrorMsg(err, 'Could not send return update email. Check SMTP settings.'));
    } finally {
      setSendingEmail(false);
    }
  };

  const addr = (current?.shippingAddress ?? {}) as Record<string, any>;
  const customerName =
    addr.fullName ||
    addr.name ||
    [current?.user?.firstName, current?.user?.lastName].filter(Boolean).join(' ') ||
    'Customer';
  const customerEmail = addr.email || current?.user?.email || 'Not provided';
  const customerPhone = addr.phone || 'Not provided';
  const fullAddress = [
    addr.street || addr.line1,
    addr.city,
    addr.state,
    addr.postalCode || addr.postcode,
    addr.country,
  ].filter(Boolean).join(', ');
  const mapUrl =
    addr.googleMapsUrl ||
    (typeof addr.latitude === 'number' && typeof addr.longitude === 'number'
      ? `https://www.google.com/maps?q=${addr.latitude},${addr.longitude}`
      : null);

  return (
    <div>
      <PageHeader title="Returns" subtitle="Manage customer return requests and email status updates">
        <button style={btnSecondaryStyle} onClick={onRefresh} disabled={loading}>
          <RefreshCw size={12} /> {loading ? 'Refreshing...' : 'Refresh Returns'}
        </button>
      </PageHeader>

      {returns.length === 0 ? (
        <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 48, textAlign: 'center', color: ADMIN_STONE, fontSize: '0.76rem' }}>
          No return requests yet. Enable returns on any product (Products tab) or order item (Orders tab) to let customers submit returns.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
          {/* Return List */}
          <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, overflow: 'hidden', maxHeight: '78vh', overflowY: 'auto' }}>
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${ADMIN_BORDER}` }}>
              <span style={{ fontSize: '0.6rem', letterSpacing: '0.15em', textTransform: 'uppercase', color: ADMIN_STONE }}>
                {returns.length} Return{returns.length === 1 ? '' : 's'}
              </span>
            </div>
            {returns.map((r) => {
              const meta = RETURN_STATUS_META[r.status] || { label: r.status, color: ADMIN_CHAMPAGNE };
              const rAddr = (r.shippingAddress ?? {}) as Record<string, any>;
              const rName = rAddr.fullName || rAddr.name || [r.user?.firstName, r.user?.lastName].filter(Boolean).join(' ') || r.user?.email || 'Customer';
              return (
                <button
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  style={{
                    width: '100%',
                    padding: '14px 16px',
                    background: selectedId === r.id ? 'rgba(197,168,128,0.1)' : 'transparent',
                    border: 'none',
                    borderBottom: `1px solid ${ADMIN_BORDER}`,
                    borderLeft: selectedId === r.id ? `2px solid ${ADMIN_CHAMPAGNE}` : '2px solid transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span style={{ fontSize: '0.72rem', color: '#F3F1EC' }}>{r.returnNumber}</span>
                    <span style={{ fontSize: '0.55rem', padding: '1px 6px', border: `1px solid ${meta.color}`, color: meta.color }}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="truncate" style={{ fontSize: '0.64rem', color: '#C9C5BC' }}>{rName}</div>
                  <div style={{ fontSize: '0.56rem', color: ADMIN_STONE, marginTop: 3 }}>
                    Order {r.orderNumber || '—'} · {(r.items || []).length} item(s)
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail + Email Composer */}
          {current && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
                <div className="flex flex-wrap justify-between items-start gap-3 mb-4">
                  <div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.4rem', color: '#F3F1EC' }}>
                      {current.returnNumber}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: ADMIN_STONE }}>
                      Order <strong style={{ color: ADMIN_CHAMPAGNE }}>{current.orderNumber || current.orderId}</strong> · Requested{' '}
                      {new Date(current.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.62rem',
                      padding: '4px 12px',
                      border: `1px solid ${(RETURN_STATUS_META[current.status] || { color: ADMIN_CHAMPAGNE }).color}`,
                      color: (RETURN_STATUS_META[current.status] || { color: ADMIN_CHAMPAGNE }).color,
                      textTransform: 'uppercase',
                      letterSpacing: '0.1em',
                    }}
                  >
                    {(RETURN_STATUS_META[current.status] || { label: current.status }).label}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t" style={{ borderColor: ADMIN_BORDER, fontSize: '0.7rem' }}>
                  <div className="space-y-1.5">
                    <div style={{ ...labelStyle, marginBottom: 4 }}>Customer</div>
                    <div style={{ color: '#F3F1EC', fontWeight: 600 }}>{customerName}</div>
                    <div style={{ color: '#C9C5BC', wordBreak: 'break-all' }}>{customerEmail}</div>
                    <div style={{ color: '#C9C5BC' }}>{customerPhone}</div>
                  </div>
                  <div className="space-y-1.5">
                    <div style={{ ...labelStyle, marginBottom: 4 }}>Pickup Location</div>
                    <div style={{ color: '#C9C5BC', lineHeight: 1.5 }}>{fullAddress || 'Not provided'}</div>
                    {mapUrl && (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ ...btnSecondaryStyle, padding: '4px 10px', fontSize: '0.56rem', borderColor: ADMIN_SUCCESS, color: '#68D391', textDecoration: 'none', marginTop: 4 }}
                      >
                        <ExternalLink size={10} /> Open Pickup in Google Maps
                      </a>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t space-y-2" style={{ borderColor: ADMIN_BORDER }}>
                  <div style={{ fontSize: '0.68rem', color: '#F3F1EC' }}>
                    <span style={{ color: ADMIN_STONE }}>Reason: </span>{current.reason}
                  </div>
                  {current.notes && (
                    <div style={{ fontSize: '0.66rem', color: '#C9C5BC' }}>
                      <span style={{ color: ADMIN_STONE }}>Customer Notes: </span>{current.notes}
                    </div>
                  )}
                  <div className="space-y-1.5 pt-2">
                    <div style={labelStyle}>Items Being Returned</div>
                    {(current.items || []).map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 px-3 py-2" style={{ backgroundColor: ADMIN_PANEL, border: `1px solid ${ADMIN_BORDER}`, fontSize: '0.68rem' }}>
                        <span style={{ color: '#F3F1EC' }}>{it.productName} × {it.quantity}</span>
                        <span style={{ color: ADMIN_CHAMPAGNE }}>₹{(Number(it.priceUSD || 0) * Number(it.quantity || 1)).toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Status & Send Return Update Email */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <SectionTitle icon={<Mail size={14} />}>Update Status &amp; Email Customer</SectionTitle>

                {feedback && (
                  <div style={{ padding: 10, backgroundColor: 'rgba(45,138,90,0.12)', border: `1px solid ${ADMIN_SUCCESS}`, color: '#8FE0B0', fontSize: '0.68rem' }}>
                    {feedback}
                  </div>
                )}
                {errorMsg && (
                  <div style={{ padding: 10, backgroundColor: 'rgba(204,34,68,0.12)', border: `1px solid ${ADMIN_DANGER}`, color: '#FFB4C0', fontSize: '0.68rem' }}>
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <FormField label="Return Status">
                    <select
                      style={selectStyle}
                      value={statusDraft}
                      onChange={(e) => applyTemplate(e.target.value as ReturnStatus)}
                    >
                      {RETURN_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {RETURN_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label="Internal Admin Notes">
                    <input
                      style={inputStyle}
                      value={adminNotesDraft}
                      onChange={(e) => setAdminNotesDraft(e.target.value)}
                      placeholder="Courier AWB, pickup date, inspection note..."
                    />
                  </FormField>
                </div>

                <div>
                  <div style={{ ...labelStyle, marginBottom: 6 }}>Quick Email Templates</div>
                  <div className="flex flex-wrap gap-1.5">
                    {RETURN_STATUS_OPTIONS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => applyTemplate(st)}
                        style={{
                          ...btnSecondaryStyle,
                          padding: '4px 10px',
                          fontSize: '0.55rem',
                          borderColor: statusDraft === st ? ADMIN_CHAMPAGNE : ADMIN_BORDER,
                          color: statusDraft === st ? ADMIN_CHAMPAGNE : ADMIN_STONE,
                        }}
                      >
                        {RETURN_STATUS_META[st].label}
                      </button>
                    ))}
                  </div>
                </div>

                <FormField label={`Email Subject (to ${customerEmail})`}>
                  <input
                    style={inputStyle}
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                  />
                </FormField>

                <FormField label="Email Update Message">
                  <textarea
                    rows={4}
                    style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
                    value={emailMessage}
                    onChange={(e) => setEmailMessage(e.target.value)}
                    placeholder="Write an update regarding pickup time, courier partner, refund status..."
                  />
                </FormField>

                <div className="flex flex-wrap gap-3">
                  <button style={btnPrimaryStyle} disabled={sendingEmail} onClick={handleSendUpdateEmail}>
                    <Send size={12} /> {sendingEmail ? 'Sending Email...' : 'Save Status & Send Update Email'}
                  </button>
                  <button style={btnSecondaryStyle} disabled={savingStatus} onClick={handleSaveStatus}>
                    <Save size={12} /> {savingStatus ? 'Saving...' : 'Save Status Only'}
                  </button>
                </div>
              </div>

              {/* Email History Log */}
              <div style={{ backgroundColor: ADMIN_SURFACE, border: `1px solid ${ADMIN_BORDER}`, borderRadius: 2, padding: 24 }}>
                <SectionTitle icon={<ListChecks size={14} />}>Email History ({(current.emailLogs || []).length})</SectionTitle>
                {(current.emailLogs || []).length === 0 ? (
                  <p style={{ fontSize: '0.68rem', color: ADMIN_STONE, marginTop: 10 }}>No emails logged yet.</p>
                ) : (
                  <div className="space-y-2 mt-3">
                    {(current.emailLogs || []).slice().reverse().map((log, i) => (
                      <div key={i} style={{ backgroundColor: ADMIN_PANEL, border: `1px solid ${ADMIN_BORDER}`, padding: 12, fontSize: '0.65rem' }}>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span style={{ color: log.sent ? '#68D391' : ADMIN_DANGER, fontWeight: 600 }}>
                            {log.type} · {log.sent ? 'SENT' : 'FAILED'}
                          </span>
                          <span style={{ color: ADMIN_STONE }}>
                            {new Date(log.sentAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        </div>
                        <div style={{ color: '#F3F1EC', marginBottom: 2 }}>{log.subject}</div>
                        <div style={{ color: ADMIN_STONE }}>To: {log.recipient || '—'} · By: {log.sentBy || 'SYSTEM'}</div>
                        {log.reason && <div style={{ color: '#FFB4C0', marginTop: 4 }}>{log.reason}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
