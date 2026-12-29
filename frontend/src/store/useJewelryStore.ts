import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CartItem,
  Category,
  SavedDesign,
  VaultItem,
  Order,
  OrderStage,
  UserProfile,
  JewelryConfig,
  JewelryProduct,
  Currency,
  AccountTab,
  User,
  PricingRates,
  CmsSettings,
  CommunityDesign,
} from '../types/jewelry';
import { encodeSkuFromConfig } from '../utils/skuEngine';
import { PRICING_RATES } from '../utils/pricingEngine';
import {
  MOCK_SAVED_DESIGNS,
  MOCK_VAULT_ITEMS,
  MOCK_USER_PROFILE,
} from '../data/mockUserData';
import { DEFAULT_CATEGORIES, MOCK_CATALOG, COMMUNITY_DESIGNS } from '../data/mockCatalog';
import { authApi, categoriesApi, cmsApi, isMockToken, ordersApi, productsApi } from '../services/api';
import { getPrimaryProductImage } from '../utils/productImages';

function normalizeCartQty(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.floor(num));
}

function normalizeCartPrice(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

export type AuthModalView = 'login' | 'register' | 'forgot-password' | 'magic-otp';

const DEFAULT_CMS_SETTINGS: CmsSettings = {
  announcementBarVisible: true,
  announcementBarText: 'HANDCRAFTED WITH LOVE · FREE INSURED SHIPPING ON ALL ORDERS',
  sizingKitPrice: 0,
  heroHeadline: 'Helioraelan',
  heroSubheadline: 'Unique handmade creations, crafted with care for everyday living.',
  heroMediaUrl: '',
};

// ---------------------------------------------------------------
// Store shape
// ---------------------------------------------------------------
interface JewelryStore {
  // UI state
  isCartOpen: boolean;
  isSearchOpen: boolean;
  currency: Currency;
  activeAccountTab: AccountTab;

  // ── Auth ──────────────────────────────────────────────────────
  authUser: User | null;
  token: string | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalView: AuthModalView;
  authNotice: string | null;
  postAuthRedirect: string | null;

  openAuthModal: (view?: AuthModalView, redirect?: string, notice?: string) => void;
  closeAuthModal: () => void;
  setAuthModalView: (view: AuthModalView) => void;

  /** Called after successful login / register — merges guest data */
  onAuthSuccess: (user: User, token: string) => void;

  /** Sign out and clear session */
  signOut: () => void;

  /** Clear an expired/invalid session and prompt login */
  expireSession: (openModal?: boolean) => void;

  /** Hydrate auth from localStorage on app start and verify token */
  hydrateAuth: () => void;

  // ── Cart ──────────────────────────────────────────────────────
  cart: CartItem[];
  cartOpen: () => void;
  cartClose: () => void;
  addToCart: (productId: string, config: JewelryConfig, selectedOptions?: Record<string, string>) => boolean;
  removeFromCart: (itemId: string) => void;
  updateCartItemQty: (itemId: string, qty: number) => void;
  clearCart: () => void;
  cartTotal: () => number;
  cartCount: () => number;

  // ── Search ────────────────────────────────────────────────────
  searchOpen: () => void;
  searchClose: () => void;

  // ── Currency ──────────────────────────────────────────────────
  setCurrency: (currency: Currency) => void;

  // ── Account tab ───────────────────────────────────────────────
  setActiveAccountTab: (tab: AccountTab) => void;

  // ── Saved Designs ─────────────────────────────────────────────
  savedDesigns: SavedDesign[];
  saveDesign: (productId: string, productName: string, config: JewelryConfig, handle: string) => void;
  removeDesign: (id: string) => void;

  // ── Vault ─────────────────────────────────────────────────────
  vaultItems: VaultItem[];

  // ── Orders ────────────────────────────────────────────────────
  orders: Order[];
  approveCadRender: (orderId: string) => void;
  isCheckoutOpen: boolean;
  checkoutOpen: () => void;
  checkoutClose: () => void;
  appliedVoucherCode: string | null;
  setAppliedVoucherCode: (code: string | null) => void;
  onPaymentSuccess: (orderData: any, voucherGenerated?: string | null) => void;
  cancelOrder: (orderId: string, reason?: string) => Promise<boolean>;
  refundOrder: (orderId: string, reason?: string) => Promise<boolean>;
  fetchOrders: () => Promise<void>;

  // ── Legacy user profile (sizing / chain prefs) ────────────────
  user: UserProfile;
  updateFingerSize: (hand: 'left' | 'right', finger: string, size: string) => void;
  redeemSizingKit: () => void;

  // ── Catalog & Categories (live from backend) ──────────────────
  categories: Category[];
  catalog: JewelryProduct[];
  fetchCategories: () => Promise<void>;
  fetchCatalog: () => Promise<void>;

  // ── Admin: Categories ─────────────────────────────────────────
  adminSetCategories: (categories: Category[]) => void;
  adminAddCategory: (category: Category) => void;
  adminUpdateCategory: (id: string, updates: Partial<Category>) => void;
  adminDeleteCategory: (id: string) => void;

  // ── Admin: Catalog ────────────────────────────────────────────
  adminSetCatalog: (products: JewelryProduct[]) => void;
  adminAddProduct: (product: JewelryProduct) => void;
  adminUpdateProduct: (id: string, updates: Partial<JewelryProduct>) => void;
  adminDeleteProduct: (id: string) => void;
  adminToggleProductStatus: (id: string) => void;

  // ── Admin: Pricing Matrix ─────────────────────────────────────
  pricingRates: PricingRates;
  adminUpdatePricingRates: (rates: PricingRates) => void;

  // ── Admin: Order Pipeline ─────────────────────────────────────
  adminAdvanceOrderStage: (orderId: string, stage: OrderStage) => void;
  adminAttachCadRender: (orderId: string, cadUrl: string, jewellersNote: string) => void;
  adminIssueCertificate: (orderId: string) => void;

  // ── Admin: CMS Settings ───────────────────────────────────────
  cmsSettings: CmsSettings;
  fetchCmsSettings: () => Promise<void>;
  adminUpdateCmsSettings: (settings: Partial<CmsSettings>) => void;

  // ── Admin: Community Curation ─────────────────────────────────
  communityDesigns: CommunityDesign[];
  adminApproveCommunityDesign: (id: string) => void;
  adminFeatureCommunityDesign: (id: string) => void;
  adminRemoveCommunityDesign: (id: string) => void;
}

// ---------------------------------------------------------------
// Stage ordering helper
// ---------------------------------------------------------------
const STAGE_ORDER: OrderStage[] = [
  'specs_locked', 'cad_approval', 'metal_casting',
  'stone_selection', 'master_setting', 'hand_polishing',
  'quality_control', 'dispatched',
];

const STAGE_LABELS: Record<OrderStage, { label: string; description: string }> = {
  specs_locked: { label: '01. Specs Locked', description: 'Your configuration has been confirmed and sent to our design studio.' },
  cad_approval: { label: '02. 3D CAD Render Approval', description: 'Our master jeweller has created a precision 3D CAD render. Please review and approve before casting begins.' },
  metal_casting: { label: '03. Metal Casting', description: 'Your ring is being cast in solid gold using lost-wax casting by our third-generation craftsmen.' },
  stone_selection: { label: '04. Hand-Picked Stone Selection', description: 'Our gemologist hand-selects your stone from a curated lot to match your specifications precisely.' },
  master_setting: { label: '05. Master Setting', description: 'Your stone is hand-set by our master setter with loupes and precision tools.' },
  hand_polishing: { label: '06. Hand Polishing', description: 'Your piece is brought to a mirror finish using traditional hand-polishing techniques.' },
  quality_control: { label: '07. 8-Point Quality Control', description: 'Independent gemological inspection: stone security, metal integrity, finish, weight, dimensions, engraving, documentation.' },
  dispatched: { label: '08. Insured DHL Express Dispatch', description: 'Your piece ships fully insured via DHL Express with real-time tracking.' },
};

// ---------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------
export const useJewelryStore = create<JewelryStore>()(
  persist(
    (set, get) => ({
      // ── UI ─────────────────────────────────────────────────────
      isCartOpen: false,
      isSearchOpen: false,
      currency: 'INR',
      activeAccountTab: 'orders',

      // ── Auth ───────────────────────────────────────────────────
      authUser: null,
      token: null,
      isAuthenticated: false,
      authModalOpen: false,
      authModalView: 'login',
      authNotice: null,
      postAuthRedirect: null,

      openAuthModal: (view = 'login', redirect, notice) =>
        set({
          authModalOpen: true,
          authModalView: view,
          postAuthRedirect: redirect ?? null,
          authNotice: notice ?? null,
        }),

      closeAuthModal: () =>
        set({ authModalOpen: false, postAuthRedirect: null, authNotice: null }),

      setAuthModalView: (view) => set({ authModalView: view }),

      onAuthSuccess: (user, token) => {
        const { savedDesigns } = get();
        const mergedDesigns = savedDesigns.map((d) =>
          d.authorHandle === '@me' ? { ...d, authorHandle: user.authorHandle } : d
        );
        localStorage.setItem('heirest-token', token);
        localStorage.setItem('heirest-auth-user', JSON.stringify(user));
        set({
          authUser: user,
          token,
          isAuthenticated: true,
          authModalOpen: false,
          authNotice: null,
          savedDesigns: mergedDesigns,
        });
      },

      signOut: () => {
        authApi.logout();
        set({
          authUser: null,
          token: null,
          isAuthenticated: false,
          authModalOpen: false,
          postAuthRedirect: null,
          orders: [],
          cart: [],
          isCartOpen: false,
          isCheckoutOpen: false,
        });
      },

      expireSession: (openModal = true) => {
        const wasAuthenticated = get().isAuthenticated || Boolean(get().token);
        localStorage.removeItem('heirest-token');
        localStorage.removeItem('heirest-auth-user');
        set({
          authUser: null,
          token: null,
          isAuthenticated: false,
          orders: [],
          ...(openModal && wasAuthenticated ? { authModalOpen: true, authModalView: 'login' as const } : {}),
        });
      },

      hydrateAuth: () => {
        const storedToken = localStorage.getItem('heirest-token');
        const storedUser = localStorage.getItem('heirest-auth-user');
        if (!storedToken || !storedUser || isMockToken(storedToken)) {
          if (storedToken || storedUser) {
            localStorage.removeItem('heirest-token');
            localStorage.removeItem('heirest-auth-user');
          }
          set({ authUser: null, token: null, isAuthenticated: false });
          return;
        }
        try {
          const user: User = JSON.parse(storedUser);
          set({ authUser: user, token: storedToken, isAuthenticated: true });
          // Verify token against backend so stale/expired JWTs are cleared right away
          void authApi
            .me()
            .then((freshUser) => {
              if (freshUser) {
                localStorage.setItem('heirest-auth-user', JSON.stringify(freshUser));
                set({ authUser: freshUser, isAuthenticated: true });
              }
            })
            .catch((err: any) => {
              if (err?.response?.status === 401) {
                localStorage.removeItem('heirest-token');
                localStorage.removeItem('heirest-auth-user');
                set({ authUser: null, token: null, isAuthenticated: false });
              }
            });
        } catch {
          localStorage.removeItem('heirest-token');
          localStorage.removeItem('heirest-auth-user');
          set({ authUser: null, token: null, isAuthenticated: false });
        }
      },

      // ── Cart ───────────────────────────────────────────────────
      cart: [],

      cartOpen: () => set({ isCartOpen: true }),
      cartClose: () => set({ isCartOpen: false }),
      searchOpen: () => set({ isSearchOpen: true }),
      searchClose: () => set({ isSearchOpen: false }),
      setCurrency: (currency) => set({ currency }),
      setActiveAccountTab: (tab) => set({ activeAccountTab: tab }),

      addToCart: (productId, config, selectedOptions) => {
        const { authUser, isAuthenticated, token, openAuthModal, catalog, categories, pricingRates } = get();
        const liveToken = token || localStorage.getItem('heirest-token');
        if (!isAuthenticated || !liveToken || isMockToken(liveToken)) {
          openAuthModal('login', undefined, 'Please sign in to add items to your bag.');
          return false;
        }
        if (authUser?.role === 'admin') {
          window.alert('Admin accounts cannot add items to bag or place customer orders. Please use a customer account to purchase.');
          return false;
        }
        const product = catalog.find((p) => p.id === productId || p.slug === productId);
        const cleanedOptions: Record<string, string> = {};
        if (selectedOptions) {
          for (const [k, v] of Object.entries(selectedOptions)) {
            const key = k.trim();
            const val = String(v ?? '').trim();
            if (key && val) cleanedOptions[key] = val;
          }
        }
        const hasSelectedOptions = Object.keys(cleanedOptions).length > 0;

        if (!product) {
          // Support special items like 'sizing-kit'
          const sku = encodeSkuFromConfig(config);
          const item: CartItem = {
            id: `cart-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            productId,
            productName: productId === 'sizing-kit' ? 'Heliora Ring Sizing Kit' : productId,
            isConfigurable: false,
            config,
            ...(hasSelectedOptions ? { selectedOptions: cleanedOptions } : {}),
            sku,
            priceUSD: productId === 'sizing-kit' ? 19 : 0,
            quantity: normalizeCartQty(config.quantity),
            engraving: config.engraving,
            addedAt: new Date().toISOString(),
          };
          set((state) => ({ cart: [...state.cart, item], isCartOpen: true }));
          return true;
        }

        const cat = categories.find(
          (c) => c.id === product.categoryId || c.code === product.category
        );
        const isConfigurable =
          product.isConfigurable !== undefined
            ? product.isConfigurable
            : (cat?.supportsConfigurator ?? true);

        const sku = isConfigurable
          ? encodeSkuFromConfig(config)
          : (product.sku || `${product.category}-${product.slug.toUpperCase().replace(/[^A-Z0-9-]+/g, '').slice(0, 48)}`).slice(0, 120);

        const priceUSD = isConfigurable
          ? calculatePriceUSDWithRates(
              config,
              product.baseCraftsmanshipFee,
              product.metalWeightGrams,
              pricingRates
            )
          : Number(product.price ?? product.baseCraftsmanshipFee ?? 0);

        const item: CartItem = {
          id: `cart-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          productId: product.id,
          productName: product.name,
          productSlug: product.slug,
          imageUrl: getPrimaryProductImage(product),
          isConfigurable,
          isReturnable: Boolean(product.isReturnable),
          config,
          ...(hasSelectedOptions ? { selectedOptions: cleanedOptions } : {}),
          sku,
          priceUSD: normalizeCartPrice(priceUSD),
          quantity: normalizeCartQty(config.quantity),
          engraving: config.engraving,
          addedAt: new Date().toISOString(),
        };
        set((state) => ({ cart: [...state.cart, item], isCartOpen: true }));
        return true;
      },

      removeFromCart: (itemId) =>
        set((state) => ({ cart: state.cart.filter((i) => i.id !== itemId) })),

      updateCartItemQty: (itemId, qty) =>
        set((state) => ({
          cart: state.cart.map((i) =>
            i.id === itemId ? { ...i, quantity: normalizeCartQty(qty) } : i
          ),
        })),

      clearCart: () => set({ cart: [] }),

      cartTotal: () => {
        const { cart } = get();
        return cart.reduce(
          (sum, item) => sum + normalizeCartPrice(item.priceUSD) * normalizeCartQty(item.quantity),
          0
        );
      },

      cartCount: () => {
        const { cart } = get();
        return cart.reduce((sum, item) => sum + normalizeCartQty(item.quantity), 0);
      },

      // ── Saved Designs ──────────────────────────────────────────
      savedDesigns: MOCK_SAVED_DESIGNS,

      saveDesign: (productId, productName, config, handle) => {
        const sku = encodeSkuFromConfig(config);
        const { catalog, pricingRates } = get();
        const product = catalog.find((p) => p.id === productId);
        const priceUSD = product
          ? calculatePriceUSDWithRates(config, product.baseCraftsmanshipFee, product.metalWeightGrams, pricingRates)
          : 0;
        const { authUser } = get();
        const finalHandle = authUser ? authUser.authorHandle : handle || '@me';
        const newDesign: SavedDesign = {
          id: `sd-${Date.now()}`,
          productId,
          productName,
          config,
          sku,
          priceUSD,
          savedAt: new Date().toISOString(),
          authorHandle: finalHandle,
          shareUrl: `${window.location.origin}/configure/${product?.slug ?? productId}?sku=${sku}`,
        };
        set((state) => ({ savedDesigns: [newDesign, ...state.savedDesigns] }));
      },

      removeDesign: (id) =>
        set((state) => ({
          savedDesigns: state.savedDesigns.filter((d) => d.id !== id),
        })),

      // ── Vault ──────────────────────────────────────────────────
      vaultItems: MOCK_VAULT_ITEMS,

      // ── Orders & Checkout ──────────────────────────────────────
      orders: [],
      isCheckoutOpen: false,
      checkoutOpen: () => {
        const { authUser, isAuthenticated, token, openAuthModal } = get();
        const liveToken = token || localStorage.getItem('heirest-token');
        if (!isAuthenticated || !liveToken || isMockToken(liveToken)) {
          set({ isCartOpen: false, isCheckoutOpen: false });
          openAuthModal('login', undefined, 'Please sign in to proceed to checkout and payment.');
          return;
        }
        if (authUser?.role === 'admin') {
          set({ isCartOpen: false, isCheckoutOpen: false });
          window.alert('Admin accounts cannot proceed to checkout or make customer payments. Please use a customer account.');
          return;
        }
        set({ isCheckoutOpen: true, isCartOpen: false });
      },
      checkoutClose: () => set({ isCheckoutOpen: false }),
      appliedVoucherCode: null,
      setAppliedVoucherCode: (code) => set({ appliedVoucherCode: code }),

      onPaymentSuccess: (orderData, voucherGenerated) => {
        const { orders, user, authUser, appliedVoucherCode } = get();
        const existingIdx = orders.findIndex(
          (o) => o.id === orderData.id || o.orderNumber === orderData.orderNumber
        );

        let updatedOrders = [...orders];
        if (existingIdx >= 0) {
          updatedOrders[existingIdx] = {
            ...updatedOrders[existingIdx],
            ...orderData,
            orderStatus: 'PLACED',
            paymentStatus: 'CAPTURED',
            currentStage: 'specs_locked',
          };
        } else {
          updatedOrders = [orderData, ...orders];
        }

        const nextUser = {
          ...user,
          ...(voucherGenerated
            ? { sizingKitVoucherCode: voucherGenerated, sizingKitRedeemed: false }
            : {}),
          ...(appliedVoucherCode ? { sizingKitRedeemed: true } : {}),
        };

        const nextAuthUser = authUser
          ? {
              ...authUser,
              ...(voucherGenerated
                ? { sizingKitVoucherCode: voucherGenerated, sizingKitRedeemed: false }
                : {}),
              ...(appliedVoucherCode ? { sizingKitRedeemed: true } : {}),
            }
          : null;

        set({
          orders: updatedOrders,
          cart: [],
          isCartOpen: false,
          isCheckoutOpen: false,
          appliedVoucherCode: null,
          user: nextUser,
          authUser: nextAuthUser,
        });

        if (nextAuthUser) {
          localStorage.setItem('heirest-auth-user', JSON.stringify(nextAuthUser));
        }
      },

      cancelOrder: async (orderId, reason) => {
        try {
          await ordersApi.cancelOrder(orderId, reason);
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId || o.orderNumber === orderId
                ? {
                    ...o,
                    orderStatus: 'CANCELLED',
                    cancellationReason: reason || 'Customer requested order cancellation',
                    cancelledAt: new Date().toISOString(),
                  }
                : o
            ),
          }));
          return true;
        } catch {
          return false;
        }
      },

      refundOrder: async (orderId, reason) => {
        try {
          const res = await ordersApi.refundOrder(orderId, reason);
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId || o.orderNumber === orderId
                ? {
                    ...o,
                    paymentStatus: 'REFUNDED',
                    orderStatus: 'CANCELLED',
                    refundId: res.refundId || `rfnd_${Date.now()}`,
                    cancellationReason: reason || 'Refund issued',
                  }
                : o
            ),
          }));
          return true;
        } catch {
          return false;
        }
      },

      fetchOrders: async () => {
        const token = get().token || localStorage.getItem('heirest-token');
        if (!token || isMockToken(token)) {
          set({ orders: [] });
          return;
        }
        try {
          const remoteOrders = await ordersApi.getAll();
          set({ orders: Array.isArray(remoteOrders) ? remoteOrders : [] });
        } catch (err: any) {
          if (err?.response?.status === 401) {
            get().expireSession(true);
            return;
          }
          console.warn('Could not sync remote orders:', err);
        }
      },

      approveCadRender: (orderId) =>
        set((state) => ({
          orders: state.orders.map((o) => {
            if (o.id !== orderId) return o;
            const updatedStages = o.stages.map((s) =>
              s.stage === 'cad_approval'
                ? { ...s, isActive: false, isPending: false, completedAt: new Date().toISOString(), requiresApproval: false }
                : s.stage === 'metal_casting'
                ? { ...s, isActive: true, isPending: false }
                : s
            );
            return {
              ...o,
              cadRenderApproved: true,
              currentStage: 'metal_casting' as const,
              stages: updatedStages,
            };
          }),
        })),

      // ── Legacy UserProfile (sizing) ────────────────────────────
      user: MOCK_USER_PROFILE,

      updateFingerSize: (hand, finger, size) =>
        set((state) => {
          const existing = state.user.fingerSizes.find(
            (f) => f.hand === hand && f.finger === finger
          );
          const fingerSizes = existing
            ? state.user.fingerSizes.map((f) =>
                f.hand === hand && f.finger === finger ? { ...f, size } : f
              )
            : [
                ...state.user.fingerSizes,
                { hand, finger: finger as any, size },
              ];
          return { user: { ...state.user, fingerSizes } };
        }),

      redeemSizingKit: () =>
        set((state) => ({
          user: { ...state.user, sizingKitRedeemed: true },
        })),

      // ── Catalog & Categories ───────────────────────────────────
      categories: DEFAULT_CATEGORIES,
      catalog: MOCK_CATALOG,

      fetchCategories: async () => {
        try {
          const remote = await categoriesApi.getAll();
          if (Array.isArray(remote)) {
            set({ categories: remote });
          }
        } catch (err) {
          console.warn('Could not fetch categories:', err);
        }
      },

      fetchCatalog: async () => {
        try {
          const remote = await productsApi.getAll();
          if (Array.isArray(remote)) {
            set({ catalog: remote });
          }
        } catch (err) {
          console.warn('Could not fetch catalog:', err);
        }
      },

      // ── Admin: Categories ──────────────────────────────────────
      adminSetCategories: (categories) => set({ categories }),

      adminAddCategory: (category) =>
        set((state) => ({ categories: [...state.categories, category] })),

      adminUpdateCategory: (id, updates) =>
        set((state) => ({
          categories: state.categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
        })),

      adminDeleteCategory: (id) =>
        set((state) => ({
          categories: state.categories.filter((c) => c.id !== id),
        })),

      // ── Admin: Catalog ─────────────────────────────────────────
      adminSetCatalog: (catalog) => set({ catalog }),

      adminAddProduct: (product) =>
        set((state) => ({ catalog: [product, ...state.catalog] })),

      adminUpdateProduct: (id, updates) =>
        set((state) => ({
          catalog: state.catalog.map((p) => (p.id === id ? { ...p, ...updates } : p)),
        })),

      adminDeleteProduct: (id) =>
        set((state) => ({ catalog: state.catalog.filter((p) => p.id !== id) })),

      adminToggleProductStatus: (id) =>
        set((state) => ({
          catalog: state.catalog.map((p) =>
            p.id === id ? { ...p, isActive: !(p as any).isActive } : p
          ),
        })),

      // ── Admin: Pricing Matrix ───────────────────────────────────
      pricingRates: PRICING_RATES,

      adminUpdatePricingRates: (rates) => set({ pricingRates: rates }),

      // ── Admin: Order Pipeline ───────────────────────────────────
      adminAdvanceOrderStage: (orderId, stage) =>
        set((state) => ({
          orders: state.orders.map((o) => {
            if (o.id !== orderId) return o;
            const stageIdx = STAGE_ORDER.indexOf(stage);
            const updatedStages = o.stages.map((s, i) => ({
              ...s,
              completedAt: i < stageIdx ? (s.completedAt ?? new Date().toISOString()) : undefined,
              isPending: i > stageIdx,
              isActive: i === stageIdx,
              requiresApproval: s.stage === 'cad_approval' && i === stageIdx && !o.cadRenderApproved,
            }));
            return { ...o, currentStage: stage, stages: updatedStages };
          }),
        })),

      adminAttachCadRender: (orderId, cadUrl, jewellersNote) =>
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  cadRenderUrl: cadUrl,
                  cadRenderApproved: false,
                  stages: o.stages.map((s) =>
                    s.stage === 'cad_approval'
                      ? { ...s, isActive: true, isPending: false, requiresApproval: true, description: jewellersNote || s.description }
                      : s
                  ),
                  currentStage: 'cad_approval' as OrderStage,
                }
              : o
          ),
        })),

      adminIssueCertificate: (orderId) =>
        set((state) => {
          const order = state.orders.find((o) => o.id === orderId);
          if (!order) return state;
          const item = order.items[0];
          if (!item) return state;
          const cert: VaultItem = {
            id: `vi-admin-${Date.now()}`,
            orderId,
            productId: item.productId,
            productName: item.productId,
            sku: item.sku,
            config: item.config,
            purchasedAt: new Date().toISOString(),
            priceUSD: order.totalUSD,
            certificateNumber: `HRS-CERT-${Date.now()}`,
            stoneGradingReport: {
              lab: 'IGI',
              reportNumber: `IGI-${Date.now()}`,
              shape: item.config.cut,
              caratWeight: item.config.caratWeight,
              color: 'D',
              clarity: 'VS2',
              cut: 'Excellent',
              polish: 'Excellent',
              symmetry: 'Excellent',
              fluorescence: 'None',
              measurements: '6.50 × 6.48 × 4.05 mm',
            },
            insuranceValuation: Math.round(order.totalUSD * 1.25),
            resizingUsed: false,
            inspectionDue: new Date(Date.now() + 365 * 86400000).toISOString(),
          };
          return { vaultItems: [...state.vaultItems, cert] };
        }),

      // ── Admin: CMS Settings ─────────────────────────────────────
      cmsSettings: DEFAULT_CMS_SETTINGS,

      fetchCmsSettings: async () => {
        try {
          const remote = await cmsApi.get();
          if (remote) {
            set({
              cmsSettings: {
                announcementBarVisible:
                  remote.announcementBarVisible ?? DEFAULT_CMS_SETTINGS.announcementBarVisible,
                announcementBarText:
                  remote.announcementBarText ?? DEFAULT_CMS_SETTINGS.announcementBarText,
                sizingKitPrice:
                  Number(remote.sizingKitPrice) || DEFAULT_CMS_SETTINGS.sizingKitPrice,
                heroHeadline: remote.heroHeadline ?? DEFAULT_CMS_SETTINGS.heroHeadline,
                heroSubheadline: remote.heroSubheadline ?? DEFAULT_CMS_SETTINGS.heroSubheadline,
                heroMediaUrl: remote.heroMediaUrl ?? '',
              },
            });
          }
        } catch (err) {
          console.warn('Could not fetch CMS settings:', err);
        }
      },

      adminUpdateCmsSettings: (settings) =>
        set((state) => ({ cmsSettings: { ...state.cmsSettings, ...settings } })),

      // ── Admin: Community Curation ───────────────────────────────
      communityDesigns: COMMUNITY_DESIGNS,

      adminApproveCommunityDesign: (id) =>
        set((state) => ({
          communityDesigns: state.communityDesigns.map((d) =>
            d.id === id ? { ...d, approved: true } : d
          ),
        })),

      adminFeatureCommunityDesign: (id) =>
        set((state) => ({
          communityDesigns: state.communityDesigns.map((d) =>
            d.id === id ? { ...d, featured: true } : d
          ),
        })),

      adminRemoveCommunityDesign: (id) =>
        set((state) => ({
          communityDesigns: state.communityDesigns.filter((d) => d.id !== id),
        })),
    }),
    {
      name: 'heirest-store',
      version: 3,
      migrate: (persistedState: any, version: number) => {
        if (!persistedState) return persistedState;
        const next = { ...persistedState };
        if (version < 2) {
          next.currency = 'INR';
        }
        if (version < 3) {
          // Strip legacy dummy/mock orders from persisted storage
          const DUMMY_IDS = new Set(['ord-2025-0938', 'ord-2025-0721', 'ord-001', 'ord-002']);
          next.orders = Array.isArray(next.orders)
            ? next.orders.filter((o: any) => o && !DUMMY_IDS.has(o.id) && !DUMMY_IDS.has(o.orderNumber))
            : [];
          next.savedDesigns = [];
          next.vaultItems = [];
        }
        return next;
      },
      onRehydrateStorage: () => (state) => {
        if (state && Array.isArray(state.cart)) {
          state.cart = state.cart.map((item) => ({
            ...item,
            quantity: normalizeCartQty(item.quantity),
            priceUSD: normalizeCartPrice(item.priceUSD),
          }));
        }
      },
      partialize: (state) => ({
        cart: state.cart,
        savedDesigns: state.savedDesigns,
        orders: state.orders,
        currency: state.currency,
        user: state.user,
        pricingRates: state.pricingRates,
        cmsSettings: state.cmsSettings,
        vaultItems: state.vaultItems,
        communityDesigns: state.communityDesigns,
      }),
    }
  )
);

// ---------------------------------------------------------------
// Helper: price calculator that accepts a custom pricing rates object
// (allows admin pricing matrix changes to propagate immediately)
// ---------------------------------------------------------------
export function calculatePriceUSDWithRates(
  config: JewelryConfig,
  baseCraftsmanshipFee: number,
  metalWeightGrams: number,
  rates: PricingRates
): number {
  const metalCost =
    metalWeightGrams *
    (rates.metalPurityRate[config.metalPurity] ?? 0) *
    (rates.metalColorPremium[config.metalColor] ?? 1);

  const stoneCost =
    config.stoneCount *
    config.caratWeight *
    (rates.stoneTypeRate[config.stone] ?? 0) *
    (rates.cutPremiumMultiplier[config.cut] ?? 1);

  const total = baseCraftsmanshipFee + metalCost + stoneCost;
  return Math.round(total * 100) / 100;
}

// Re-export STAGE_LABELS for admin dashboard use
export { STAGE_ORDER, STAGE_LABELS };
