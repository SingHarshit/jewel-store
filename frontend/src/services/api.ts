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
  ReturnRequest,
  ReturnStatus,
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
      maps?: any;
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

// ---------------------------------------------------------------
// Auth API
// ---------------------------------------------------------------
export const authApi = {
  /** POST /auth/register */
  register: async (payload: RegisterPayload): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/register', payload);
    return res.data;
  },

  /** POST /auth/login */
  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/login', payload);
    return res.data;
  },

  /** POST /auth/magic-link  (simulated OTP — always succeeds in demo) */
  requestMagicLink: (email: string): Promise<{ sent: boolean }> =>
    withFallback(
      async () =>
        (await client.post<{ sent: boolean }>('/auth/magic-link', { email })).data,
      { sent: true }
    ),

  /** POST /auth/magic-link/verify */
  verifyOtp: async (email: string, otpCode: string): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/magic-link/verify', { email, otpCode });
    return res.data;
  },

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

  /** POST /auth/oauth/apple */
  loginWithApple: async (): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/oauth/apple');
    return res.data;
  },

  /** 1-click Demo Customer login  (@indiemoxley) — dev only */
  loginAsDemo: async (): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/demo/customer');
    return res.data;
  },

  /** 1-click Demo Admin login  (admin@heirest.com) — dev only */
  loginAsAdmin: async (): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/demo/admin');
    return res.data;
  },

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
  getAll: async (): Promise<Order[]> => {
    const res = await client.get<Order[]>('/orders');
    return Array.isArray(res.data) ? res.data : [];
  },

  getById: (id: string) =>
    withFallback(
      async () => (await client.get<Order>(`/orders/${id}`)).data,
      MOCK_ORDERS.find((o) => o.id === id) ?? null
    ),

  checkout: async (payload: CheckoutPayload) => {
    const res = await client.post<any>('/orders/checkout', payload);
    return res.data;
  },

  verifyPayment: async (payload: RazorpayVerificationPayload) => {
    const res = await client.post<any>('/orders/verify-payment', payload);
    return res.data;
  },

  reportPaymentFailure: async (payload: PaymentFailurePayload) => {
    try {
      const res = await client.post<any>('/orders/payment-failed', payload);
      return res.data;
    } catch {
      return { success: false, message: 'Could not record payment failure.' };
    }
  },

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

  requestReturn: async (
    orderId: string,
    payload: {
      items: { itemIndex?: number; itemId?: string; productId?: string; quantity?: number }[];
      reason: string;
      notes?: string;
    }
  ): Promise<{
    returnRequest: ReturnRequest;
    emailNotification?: { sent: boolean; customerEmailSent?: boolean; reason?: string };
  }> => {
    const res = await client.post(`/orders/${orderId}/returns`, payload);
    return res.data;
  },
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
// Custom Handmade Orders API
// ---------------------------------------------------------------
export type CustomOrderStatus = 'NEW' | 'QUOTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface CustomOrderRequest {
  id: string;
  requestNumber: string;
  name: string;
  email: string;
  phone?: string | null;
  category: string;
  quantity: number;
  budget: string;
  timeline: string;
  details: string;
  status: CustomOrderStatus;
  quotedPrice?: number | null;
  adminNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const customOrdersApi = {
  submit: async (payload: {
    name: string;
    email: string;
    phone?: string;
    category: string;
    quantity: number;
    budget: string;
    timeline: string;
    details: string;
  }): Promise<CustomOrderRequest> => {
    const res = await client.post<CustomOrderRequest>('/custom-orders', payload);
    return res.data;
  },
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

export const appConfigApi = {
  get: async (): Promise<{ googleMapsApiKey: string | null }> => {
    try {
      const res = await client.get<{ googleMapsApiKey: string | null }>('/config');
      return { googleMapsApiKey: res.data?.googleMapsApiKey || null };
    } catch {
      return { googleMapsApiKey: null };
    }
  },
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

  /** GET /api/v1/admin/orders */
  getOrders: async (): Promise<Order[]> => {
    const res = await client.get<Order[]>('/admin/orders');
    return Array.isArray(res.data) ? res.data : [];
  },

  /** PATCH /api/v1/admin/orders/:id/stage */
  advanceOrderStage: async (
    orderId: string,
    stage: OrderStage,
    trackingNumber?: string
  ): Promise<Order> => {
    const res = await client.patch<Order>(`/admin/orders/${orderId}/stage`, {
      stage,
      ...(trackingNumber !== undefined ? { trackingNumber } : {}),
    });
    return res.data;
  },

  /** PATCH /api/v1/admin/orders/:id/return-options */
  updateOrderReturnOptions: async (
    orderId: string,
    items: { itemIndex?: number; itemId?: string; productId?: string; isReturnable: boolean }[]
  ): Promise<Order> => {
    const res = await client.patch<Order>(`/admin/orders/${orderId}/return-options`, { items });
    return res.data;
  },

  /** GET /api/v1/admin/returns */
  getReturns: async (): Promise<ReturnRequest[]> => {
    const res = await client.get<ReturnRequest[]>('/admin/returns');
    return Array.isArray(res.data) ? res.data : [];
  },

  /** PATCH /api/v1/admin/returns/:id */
  updateReturn: async (
    returnId: string,
    payload: {
      status?: ReturnStatus;
      adminNotes?: string | null;
      sendEmail?: boolean;
      emailSubject?: string;
      emailMessage?: string;
    }
  ): Promise<{
    returnRequest: ReturnRequest;
    emailNotification?: { sent: boolean; reason?: string } | null;
  }> => {
    const res = await client.patch(`/admin/returns/${returnId}`, payload);
    return res.data;
  },

  /** POST /api/v1/admin/returns/:id/send-email */
  sendReturnEmail: async (
    returnId: string,
    payload: {
      status?: ReturnStatus;
      adminNotes?: string | null;
      subject: string;
      message: string;
    }
  ): Promise<{
    returnRequest: ReturnRequest;
    emailNotification?: { sent: boolean; recipient?: string | null; reason?: string };
  }> => {
    const res = await client.post(`/admin/returns/${returnId}/send-email`, payload);
    return res.data;
  },

  /** DELETE /api/v1/admin/orders/:id (cancelled orders only) */
  deleteOrder: async (
    orderId: string
  ): Promise<{ deleted: boolean; id: string; orderNumber: string }> => {
    const res = await client.delete(`/admin/orders/${orderId}`);
    return res.data;
  },

  /** POST /api/v1/admin/orders/:id/resend-email */
  resendOrderEmail: async (
    orderId: string
  ): Promise<{
    sent: boolean;
    storeEmailSent?: boolean;
    customerEmailSent?: boolean;
    storeRecipient?: string;
    customerRecipient?: string | null;
    invoiceAttached?: boolean;
    reason?: string;
  }> => {
    const res = await client.post<{
      sent: boolean;
      storeEmailSent?: boolean;
      customerEmailSent?: boolean;
      storeRecipient?: string;
      customerRecipient?: string | null;
      invoiceAttached?: boolean;
      reason?: string;
    }>(`/admin/orders/${orderId}/resend-email`);
    return res.data;
  },

  /** POST /api/v1/admin/orders/:id/send-email */
  sendCustomerOrderEmail: async (
    orderId: string,
    payload: { subject: string; message: string }
  ): Promise<{ sent: boolean; recipient?: string | null; reason?: string }> => {
    const res = await client.post(`/admin/orders/${orderId}/send-email`, payload);
    return res.data;
  },

  /** GET /api/v1/admin/email/status */
  getEmailStatus: async (): Promise<{
    configured: boolean;
    host: string;
    port: number;
    secure?: boolean;
    sender: string | null;
    notificationEmail: string;
    lastError?: string | null;
    lastSuccessAt?: string | null;
  }> => {
    const res = await client.get('/admin/email/status');
    return res.data;
  },

  /** POST /api/v1/admin/email/test */
  sendTestEmail: async (): Promise<{ sent: boolean; reason?: string; to: string }> => {
    const res = await client.post('/admin/email/test');
    return res.data;
  },

  /** POST /api/v1/admin/orders/:id/resend-whatsapp */
  resendOrderWhatsApp: async (
    orderId: string
  ): Promise<{
    sent: boolean;
    configured?: boolean;
    notOnWhatsApp?: boolean;
    to?: string | null;
    reason?: string;
  }> => {
    const res = await client.post(`/admin/orders/${orderId}/resend-whatsapp`);
    return res.data;
  },

  /** GET /api/v1/admin/whatsapp/status */
  getWhatsAppStatus: async (): Promise<{
    configured: boolean;
    officialNumber: string;
    hasTemplate: boolean;
    templateName: string | null;
    lastError?: string | null;
    lastSuccessAt?: string | null;
  }> => {
    const res = await client.get('/admin/whatsapp/status');
    return res.data;
  },

  /** POST /api/v1/admin/whatsapp/test */
  sendTestWhatsApp: async (
    phone: string
  ): Promise<{ sent: boolean; to?: string | null; reason?: string }> => {
    const res = await client.post('/admin/whatsapp/test', { phone });
    return res.data;
  },

  /** GET /api/v1/admin/custom-orders */
  getCustomOrders: async (): Promise<CustomOrderRequest[]> => {
    const res = await client.get<CustomOrderRequest[]>('/admin/custom-orders');
    return res.data;
  },

  /** PATCH /api/v1/admin/custom-orders/:id */
  updateCustomOrder: async (
    id: string,
    payload: {
      status?: CustomOrderStatus;
      quotedPrice?: number | null;
      adminNotes?: string | null;
    }
  ): Promise<CustomOrderRequest> => {
    const res = await client.patch<CustomOrderRequest>(`/admin/custom-orders/${id}`, payload);
    return res.data;
  },

  /** DELETE /api/v1/admin/custom-orders/:id */
  deleteCustomOrder: async (id: string): Promise<{ deleted: boolean; id: string }> => {
    const res = await client.delete<{ deleted: boolean; id: string }>(`/admin/custom-orders/${id}`);
    return res.data;
  },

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
};
