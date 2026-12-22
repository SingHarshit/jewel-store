import axios from 'axios';
import type {
  Category,
  AdminCategoryInput,
  JewelryProduct,
  JewelryConfig,
  Order,
  OrderStage,
  SavedDesign,
  UserProfile,
  User,
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  PricingRates,
  CmsSettings,
  VaultItem,
  CheckoutPayload,
  RazorpayVerificationPayload,
  PaymentFailurePayload,
} from '../types/jewelry';
import { DEFAULT_CATEGORIES, MOCK_CATALOG } from '../data/mockCatalog';
import { MOCK_ORDERS, MOCK_SAVED_DESIGNS, MOCK_USER_PROFILE } from '../data/mockUserData';

const BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : '/api/v1');

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
});

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          prompt: (listener?: (notification: {
            isNotDisplayed: () => boolean;
            isSkippedMoment: () => boolean;
            getNotDisplayedReason: () => string;
            getSkippedReason: () => string;
          }) => void) => void;
        };
      };
    };
  }
}

export const AUTH_EXPIRED_EVENT = 'heirest:auth-expired';

const AUTH_SUBMIT_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/oauth/',
  '/auth/demo/',
  '/auth/magic-link',
  '/auth/config',
];

export function isMockToken(token: string | null | undefined): boolean {
  return Boolean(token && token.startsWith('mock-jwt-'));
}

// ── Auto-attach Bearer token ─────────────────────────────────
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('heirest-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Handle 401 Invalid / Expired Token globally ──────────────
client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url ?? '');
    const isAuthSubmit = AUTH_SUBMIT_PATHS.some((p) => requestUrl.includes(p));

    if (status === 401 && !isAuthSubmit) {
      const hadToken = Boolean(localStorage.getItem('heirest-token'));
      localStorage.removeItem('heirest-token');
      localStorage.removeItem('heirest-auth-user');
      if (hadToken && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
      }
    }

    return Promise.reject(error);
  }
);

// ---------------------------------------------------------------
// Fallback-aware API wrapper
// ---------------------------------------------------------------
async function withFallback<T>(apiFn: () => Promise<T>, fallback: T | (() => T)): Promise<T> {
  try {
    return await apiFn();
  } catch (err: any) {
    // Re-throw real HTTP errors (400/401/403/404/409) when backend responded
    if (err?.response) {
      const serverMsg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message;
      const wrapped = new Error(serverMsg);
      (wrapped as any).response = err.response;
      throw wrapped;
    }
    return typeof fallback === 'function' ? (fallback as () => T)() : fallback;
  }
}

// ---------------------------------------------------------------
// DEMO Customer account (pre-loaded for 1-click testing)
// ---------------------------------------------------------------
export const DEMO_USER: User = {
  id: 'demo-001',
  firstName: 'India',
  lastName: 'Moxley',
  email: 'india@heirest.co',
  authorHandle: '@indiemoxley',
  membershipTier: 'Collector',
  role: 'customer',
  sizingKitVoucherCode: 'HEIREST-KIT-19',
  savedSizes: [
    { hand: 'left', finger: 'ring', size: 'N' },
    { hand: 'right', finger: 'index', size: 'O' },
  ],
  createdAt: '2024-03-15T10:00:00Z',
};

// ---------------------------------------------------------------
// DEMO Admin account (pre-loaded for 1-click admin testing)
// ---------------------------------------------------------------
export const DEMO_ADMIN: User = {
  id: 'admin-001',
  firstName: 'Heirest',
  lastName: 'Admin',
  email: 'admin@heirest.com',
  authorHandle: '@heirest_admin',
  membershipTier: 'Founding Author',
  role: 'admin',
  createdAt: '2023-01-01T00:00:00Z',
};

const DEMO_TOKEN = 'mock-jwt-demo-collector-token';
const DEMO_ADMIN_TOKEN = 'mock-jwt-admin-heirest-token';

// Internal type for mock localStorage user (with hashed password)
type MockUserRecord = User & { _password?: string };


// ── localStorage mock persistence helpers ─────────────────────
function getMockUsers(): MockUserRecord[] {
  try {
    return JSON.parse(localStorage.getItem('heirest-mock-users') ?? '[]');
  } catch {
    return [];
  }
}
function saveMockUsers(users: MockUserRecord[]): void {
  localStorage.setItem('heirest-mock-users', JSON.stringify(users));
}

function generateHandle(firstName: string, lastName: string): string {
  const base = `@${firstName.toLowerCase()}${lastName.toLowerCase().slice(0, 4)}`;
  return base.replace(/[^a-z@]/g, '');
}

function buildTokenFor(userId: string): string {
  return `mock-jwt-${userId}-${Date.now()}`;
}

// ---------------------------------------------------------------
// Auth API  (tries real backend → falls back to localStorage mock)
// ---------------------------------------------------------------
export const authApi = {
  /** POST /auth/register */
  register: (payload: RegisterPayload): Promise<AuthResponse> =>
    withFallback(
      async () => (await client.post<AuthResponse>('/auth/register', payload)).data,
      (() => {
        const users = getMockUsers();
        if (users.find((u) => u.email === payload.email)) {
          throw new Error('Email already registered');
        }
        const newUser: User = {
          id: `usr-${Date.now()}`,
          firstName: payload.firstName,
          lastName: payload.lastName,
          email: payload.email,
          authorHandle: payload.authorHandle
            ? `@${payload.authorHandle.replace(/^@/, '')}`
            : generateHandle(payload.firstName, payload.lastName),
          membershipTier: 'Private Client',
          role: 'customer',
          sizingKitVoucherCode: `HEIREST-KIT-${Math.floor(10 + Math.random() * 90)}`,
          savedSizes: [],
          createdAt: new Date().toISOString(),
        };
        const record: MockUserRecord = { ...newUser, _password: payload.password };
        saveMockUsers([...users, record]);
        const token = buildTokenFor(newUser.id);
        localStorage.setItem('heirest-token', token);
        localStorage.setItem('heirest-auth-user', JSON.stringify(newUser));
        return { user: newUser, token };
      })()
    ),

  /** POST /auth/login */
  login: (payload: LoginPayload): Promise<AuthResponse> =>
    withFallback(
      async () => (await client.post<AuthResponse>('/auth/login', payload)).data,
      (() => {
        // Check if logging in as admin
        if (payload.email === 'admin@heirest.com') {
          localStorage.setItem('heirest-token', DEMO_ADMIN_TOKEN);
          localStorage.setItem('heirest-auth-user', JSON.stringify(DEMO_ADMIN));
          return { user: DEMO_ADMIN, token: DEMO_ADMIN_TOKEN };
        }
        const users = getMockUsers();
        const found = users.find(
          (u) =>
            u.email === payload.email &&
            (payload.password === undefined || u._password === payload.password)
        );
        if (!found) throw new Error('Invalid credentials');
        const { _password: _p, ...user } = found as MockUserRecord;
        void _p;
        const token = buildTokenFor(user.id);
        localStorage.setItem('heirest-token', token);
        localStorage.setItem('heirest-auth-user', JSON.stringify(user));
        return { user, token };
      })()
    ),

  /** POST /auth/magic-link  (simulated OTP — always succeeds in demo) */
  requestMagicLink: (email: string): Promise<{ sent: boolean }> =>
    withFallback(
      async () =>
        (await client.post<{ sent: boolean }>('/auth/magic-link', { email })).data,
      { sent: true }
    ),

  /** POST /auth/magic-link/verify */
  verifyOtp: (email: string, otpCode: string): Promise<AuthResponse> =>
    withFallback(
      async () =>
        (await client.post<AuthResponse>('/auth/magic-link/verify', { email, otpCode })).data,
      (() => {
        // Any 6-digit code passes in demo
        if (otpCode.length !== 6) throw new Error('Invalid OTP');
        const users = getMockUsers();
        const found = users.find((u: any) => u.email === email);
        const user: User = found
          ? (found as any)
          : {
              id: `usr-otp-${Date.now()}`,
              firstName: email.split('@')[0],
              lastName: '',
              email,
              authorHandle: `@${email.split('@')[0]}`,
              membershipTier: 'Private Client' as const,
              role: 'customer' as const,
              sizingKitVoucherCode: `HEIREST-KIT-${Math.floor(10 + Math.random() * 90)}`,
              savedSizes: [],
              createdAt: new Date().toISOString(),
            };
        const token = buildTokenFor(user.id);
        localStorage.setItem('heirest-token', token);
        localStorage.setItem('heirest-auth-user', JSON.stringify(user));
        return { user, token };
      })()
    ),

  /** GET /auth/config — public auth configuration (never exposes secrets) */
  getConfig: async (): Promise<{ googleClientId: string | null }> => {
    try {
      const res = await client.get<{ googleClientId: string | null }>('/auth/config');
      return { googleClientId: res.data?.googleClientId || null };
    } catch {
      return { googleClientId: null };
    }
  },

  /** Sign in with a real Google Identity Services credential. */
  loginWithGoogle: async (): Promise<AuthResponse> => {
    let clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
    if (!clientId) {
      const cfg = await authApi.getConfig();
      clientId = cfg.googleClientId?.trim() || '';
    }
    if (!clientId) {
      throw new Error(
        'Google sign-in is not configured on the server. Set GOOGLE_CLIENT_ID (backend) or VITE_GOOGLE_CLIENT_ID (frontend build).'
      );
    }

    if (!window.google) {
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>(
          'script[src="https://accounts.google.com/gsi/client"]'
        );
        if (existing) {
          existing.addEventListener('load', () => resolve(), { once: true });
          existing.addEventListener('error', () => reject(new Error('Could not load Google sign-in.')), { once: true });
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Could not load Google sign-in.'));
        document.head.appendChild(script);
      });
    }

    if (!window.google) {
      throw new Error('Google sign-in could not be initialized.');
    }

    const credential = await new Promise<string>((resolve, reject) => {
      let settled = false;
      window.google!.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          settled = true;
          resolve(response.credential);
        }
      });
      window.google!.accounts.id.prompt((notification) => {
        if (!settled && (notification.isNotDisplayed() || notification.isSkippedMoment())) {
          reject(new Error('Google sign-in was not displayed. Check the authorized origin in Google Cloud Console.'));
        }
      });
    });

    return (await client.post<AuthResponse>('/auth/oauth/google', { credential })).data;
  },

  /** POST /auth/oauth/apple  (simulated) */
  loginWithApple: (): Promise<AuthResponse> =>
    withFallback(
      async () => (await client.post<AuthResponse>('/auth/oauth/apple')).data,
      (() => {
        const user: User = {
          id: `usr-apple-${Date.now()}`,
          firstName: 'Charlotte',
          lastName: 'Ashworth',
          email: `charlotte.ashworth.${Date.now()}@icloud.com`,
          authorHandle: '@charlotteashworth',
          membershipTier: 'Private Client',
          role: 'customer',
          sizingKitVoucherCode: `HEIREST-KIT-${Math.floor(10 + Math.random() * 90)}`,
          savedSizes: [],
          createdAt: new Date().toISOString(),
        };
        const token = buildTokenFor(user.id);
        localStorage.setItem('heirest-token', token);
        localStorage.setItem('heirest-auth-user', JSON.stringify(user));
        return { user, token };
      })()
    ),

  /** 1-click Demo Customer login  (@indiemoxley) */
  loginAsDemo: (): Promise<AuthResponse> =>
    withFallback(
      async () => (await client.post<AuthResponse>('/auth/demo/customer')).data,
      () => {
        localStorage.setItem('heirest-token', DEMO_TOKEN);
        localStorage.setItem('heirest-auth-user', JSON.stringify(DEMO_USER));
        return { user: DEMO_USER, token: DEMO_TOKEN };
      }
    ),

  /** 1-click Demo Admin login  (admin@heirest.com) */
  loginAsAdmin: (): Promise<AuthResponse> =>
    withFallback(
      async () => (await client.post<AuthResponse>('/auth/demo/admin')).data,
      () => {
        localStorage.setItem('heirest-token', DEMO_ADMIN_TOKEN);
        localStorage.setItem('heirest-auth-user', JSON.stringify(DEMO_ADMIN));
        return { user: DEMO_ADMIN, token: DEMO_ADMIN_TOKEN };
      }
    ),

  /** GET /auth/me  — validates token on app load */
  me: (): Promise<User | null> =>
    withFallback(
      async () => {
        const res = await client.get<any>('/auth/me');
        return res.data?.user ?? res.data;
      },
      () => {
        const raw = localStorage.getItem('heirest-auth-user');
        if (!raw) return null;
        try { return JSON.parse(raw) as User; } catch { return null; }
      }
    ),

  /** POST /auth/logout */
  logout: (): Promise<void> =>
    withFallback(
      async () => { await client.post('/auth/logout'); },
      (() => {
        localStorage.removeItem('heirest-token');
        localStorage.removeItem('heirest-auth-user');
      })()
    ),
};

// ---------------------------------------------------------------
// Categories API
// ---------------------------------------------------------------
export const categoriesApi = {
  getAll: (): Promise<Category[]> =>
    withFallback(
      async () => (await client.get<Category[]>('/catalog/categories')).data,
      DEFAULT_CATEGORIES
    ),

  getBySlug: (slug: string): Promise<Category | null> =>
    withFallback(
      async () => (await client.get<Category>(`/catalog/categories/${slug}`)).data,
      () => DEFAULT_CATEGORIES.find((c) => c.slug === slug || c.code === slug.toUpperCase()) ?? null
    ),
};

// ---------------------------------------------------------------
// Products API
// ---------------------------------------------------------------
export const productsApi = {
  getAll: (params?: { category?: string; search?: string; tag?: string; sort?: string }) =>
    withFallback(
      async () => {
        const res = await client.get<JewelryProduct[] | { items: JewelryProduct[] }>('/catalog', { params });
        return Array.isArray(res.data) ? res.data : res.data.items;
      },
      MOCK_CATALOG
    ),

  getBySlug: (slug: string) =>
    withFallback(
      async () => (await client.get<JewelryProduct>(`/catalog/${slug}`)).data,
      () => MOCK_CATALOG.find((p) => p.slug === slug) ?? null
    ),

  getByCategory: (category: string) =>
    withFallback(
      async () =>
        (await client.get<JewelryProduct[]>(`/catalog?category=${encodeURIComponent(category)}`)).data,
      () =>
        category === 'all'
          ? MOCK_CATALOG
          : MOCK_CATALOG.filter(
              (p) =>
                p.category.toLowerCase() === category.toLowerCase() ||
                p.category === category.slice(0, 2).toUpperCase()
            )
    ),
};

// ---------------------------------------------------------------
// Orders API
// ---------------------------------------------------------------
export const ordersApi = {
  getAll: () =>
    withFallback(
      async () => (await client.get<Order[]>('/orders')).data,
      MOCK_ORDERS
    ),

  getById: (id: string) =>
    withFallback(
      async () => (await client.get<Order>(`/orders/${id}`)).data,
      MOCK_ORDERS.find((o) => o.id === id) ?? null
    ),

  checkout: (payload: CheckoutPayload) =>
    withFallback(
      async () => (await client.post<any>('/orders/checkout', payload)).data,
      (() => {
        const subtotal = payload.items.reduce(
          (sum, item) => sum + (item.priceUSD || 2500) * (item.quantity || 1),
          0
        );
        const discount = payload.sizingKitVoucherCode ? 19 : 0;
        const total = Math.max(0, subtotal - discount);
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        const orderNumber = `HRS-${new Date().getFullYear()}-${randomNum}`;
        const razorpayOrderId = `order_mock_${Date.now().toString(36)}`;

        return {
          id: `ord-local-${Date.now()}`,
          orderNumber,
          totalUSD: total,
          totalAmount: total,
          amountInCents: Math.round(total * 100),
          currency: payload.currency || 'USD',
          orderStatus: 'PENDING_PAYMENT' as const,
          paymentStatus: 'PENDING' as const,
          razorpayOrderId,
          razorpayKeyId: 'rzp_test_HeirestDemoKey2026',
          currentStage: 'specs_locked' as const,
          stages: [
            { stage: 'specs_locked', label: '01. Specs Locked', description: 'Your configuration has been confirmed and sent to our design studio.', isActive: true, isPending: false },
            { stage: 'cad_approval', label: '02. 3D CAD Render Approval', description: 'Our master jeweller has created a precision 3D CAD render.', isActive: false, isPending: true },
            { stage: 'metal_casting', label: '03. Metal Casting', description: 'Your ring is being cast in solid gold.', isActive: false, isPending: true },
            { stage: 'stone_selection', label: '04. Hand-Picked Stone Selection', description: 'Our gemologist hand-selects your stone.', isActive: false, isPending: true },
            { stage: 'master_setting', label: '05. Master Setting', description: 'Your stone is hand-set by our master setter.', isActive: false, isPending: true },
            { stage: 'hand_polishing', label: '06. Hand Polishing', description: 'Your piece is brought to a mirror finish.', isActive: false, isPending: true },
            { stage: 'quality_control', label: '07. 8-Point Quality Control', description: 'Independent gemological inspection.', isActive: false, isPending: true },
            { stage: 'dispatched', label: '08. Insured DHL Express Dispatch', description: 'Your piece ships fully insured.', isActive: false, isPending: true }
          ],
          voucherApplied: discount > 0,
          voucherDiscount: discount,
          placedAt: new Date().toISOString()
        };
      })()
    ),

  verifyPayment: (payload: RazorpayVerificationPayload) =>
    withFallback(
      async () => (await client.post<any>('/orders/verify-payment', payload)).data,
      (() => {
        return {
          success: true,
          message: 'Payment verified and captured. 8-stage manufacturing pipeline unlocked.',
          order: {
            id: payload.orderId,
            orderStatus: 'PLACED',
            paymentStatus: 'CAPTURED',
            currentStage: 'specs_locked',
            razorpayPaymentId: payload.razorpayPaymentId,
            razorpayOrderId: payload.razorpayOrderId
          },
          sizingKitVoucherGenerated: `HEIREST-KIT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
        };
      })()
    ),

  reportPaymentFailure: (payload: PaymentFailurePayload) =>
    withFallback(
      async () => (await client.post<any>('/orders/payment-failed', payload)).data,
      { success: false, message: 'Payment recorded as failed.' }
    ),

  cancelOrder: (orderId: string, reason?: string) =>
    withFallback(
      async () => (await client.post<any>(`/orders/${orderId}/cancel`, { reason })).data,
      { success: true, message: 'Order cancelled successfully' }
    ),

  refundOrder: (orderId: string, reason?: string, amount?: number) =>
    withFallback(
      async () => (await client.post<any>(`/orders/${orderId}/refund`, { reason, amount })).data,
      { success: true, message: 'Refund initiated', refundId: `rfnd_${Date.now()}` }
    ),

  approveCad: (orderId: string) =>
    withFallback(
      async () =>
        (await client.post<{ success: boolean }>(`/orders/${orderId}/approve-cad`)).data,
      { success: true }
    ),
};

// ---------------------------------------------------------------
// Designs API
// ---------------------------------------------------------------
export const designsApi = {
  getAll: () =>
    withFallback(
      async () => (await client.get<SavedDesign[]>('/designs')).data,
      MOCK_SAVED_DESIGNS
    ),

  save: (productId: string, config: JewelryConfig, handle: string) =>
    withFallback(
      async () =>
        (await client.post<SavedDesign>('/designs', { productId, config, handle })).data,
      null
    ),

  delete: (id: string) =>
    withFallback(
      async () =>
        (await client.delete<{ success: boolean }>(`/designs/${id}`)).data,
      { success: true }
    ),
};

// ---------------------------------------------------------------
// User API
// ---------------------------------------------------------------
export const userApi = {
  getProfile: () =>
    withFallback(
      async () => (await client.get<UserProfile>('/user/profile')).data,
      MOCK_USER_PROFILE
    ),

  updateProfile: (data: Partial<UserProfile>) =>
    withFallback(
      async () => (await client.patch<UserProfile>('/user/profile', data)).data,
      { ...MOCK_USER_PROFILE, ...data }
    ),
};

// ---------------------------------------------------------------
// Pricing API
// ---------------------------------------------------------------
export const pricingApi = {
  calculate: (productId: string, config: JewelryConfig) =>
    withFallback(
      async () =>
        (await client.post<{ priceUSD: number }>('/pricing/calculate', { productId, config }))
          .data,
      null
    ),
};

// ---------------------------------------------------------------
// Public Storefront CMS API
// ---------------------------------------------------------------
export const cmsApi = {
  get: (): Promise<CmsSettings | null> =>
    withFallback(
      async () => (await client.get<CmsSettings>('/cms')).data,
      null
    ),
};

// ---------------------------------------------------------------
// ADMIN API — typed REST methods with offline-only fallback
// ---------------------------------------------------------------
export const adminApi = {
  /** GET /api/v1/admin/categories */
  getCategories: (): Promise<Category[]> =>
    withFallback(
      async () => (await client.get<Category[]>('/admin/categories')).data,
      DEFAULT_CATEGORIES
    ),

  /** POST /api/v1/admin/categories */
  createCategory: async (category: AdminCategoryInput): Promise<Category> => {
    const res = await client.post<Category>('/admin/categories', category);
    return res.data;
  },

  /** PATCH /api/v1/admin/categories/:id */
  updateCategory: async (id: string, updates: Partial<AdminCategoryInput>): Promise<Category> => {
    const res = await client.patch<Category>(`/admin/categories/${id}`, updates);
    return res.data;
  },

  /** DELETE /api/v1/admin/categories/:id */
  deleteCategory: async (id: string): Promise<{ success: boolean; message?: string }> => {
    const res = await client.delete<{ success: boolean; message?: string }>(`/admin/categories/${id}`);
    return res.data;
  },

  /** GET /api/v1/admin/products */
  getProducts: (): Promise<JewelryProduct[]> =>
    withFallback(
      async () => (await client.get<JewelryProduct[]>('/admin/products')).data,
      MOCK_CATALOG
    ),

  /** POST /api/v1/admin/products */
  createProduct: async (product: Partial<JewelryProduct>): Promise<JewelryProduct> => {
    const res = await client.post<JewelryProduct>('/admin/products', product);
    return res.data;
  },

  /** PUT /api/v1/admin/products/:id */
  updateProduct: async (id: string, updates: Partial<JewelryProduct>): Promise<JewelryProduct> => {
    const res = await client.put<JewelryProduct>(`/admin/products/${id}`, updates);
    return res.data;
  },

  /** DELETE /api/v1/admin/products/:id */
  deleteProduct: async (id: string): Promise<{ success: boolean }> => {
    const res = await client.delete<{ success: boolean }>(`/admin/products/${id}`);
    return res.data;
  },

  /** PUT /api/v1/admin/pricing */
  updatePricingMatrix: (rates: PricingRates): Promise<PricingRates> =>
    withFallback(
      async () => (await client.put<PricingRates>('/admin/pricing', rates)).data,
      rates
    ),

  /** PATCH /api/v1/admin/orders/:id/stage */
  advanceOrderStage: (orderId: string, stage: OrderStage): Promise<Order> =>
    withFallback(
      async () =>
        (await client.patch<Order>(`/admin/orders/${orderId}/stage`, { stage })).data,
      () => MOCK_ORDERS.find((o) => o.id === orderId) as Order
    ),

  /** POST /api/v1/admin/vault/issue */
  issueCertificate: (orderId: string): Promise<VaultItem> =>
    withFallback(
      async () =>
        (await client.post<VaultItem>('/admin/vault/issue', { orderId })).data,
      null as unknown as VaultItem
    ),

  /** PUT /api/v1/admin/cms */
  updateCmsSettings: (settings: Partial<CmsSettings>): Promise<CmsSettings> =>
    withFallback(
      async () => (await client.put<CmsSettings>('/admin/cms', settings)).data,
      settings as CmsSettings
    ),

  /** POST /api/v1/admin/uploads — uploads a local image file to backend storage */
  uploadImage: async (file: File): Promise<{ url: string; id?: string; filename: string; mimeType: string; sizeBytes: number }> => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      throw new Error('Please select a PNG, JPG, WebP, or GIF image.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Image must be 5 MB or smaller.');
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not read the selected image file.'));
      };
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.readAsDataURL(file);
    });

    return withFallback(
      async () => {
        const res = await client.post<{
          url: string;
          id: string;
          filename: string;
          mimeType: string;
          sizeBytes: number;
        }>('/admin/uploads', {
          dataUrl,
          filename: file.name,
        }, { timeout: 30000 });
        return res.data;
      },
      () => ({
        url: dataUrl,
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      })
    );
  },
};
