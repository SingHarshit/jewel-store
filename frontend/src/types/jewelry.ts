// ============================================================
// HEIREST — Core TypeScript Interfaces
// ============================================================

export type MetalPurity = '9K' | '14K' | '18K' | 'PT950';
export type MetalColor = 'YG' | 'WG' | 'RG' | 'PT';
export type StoneType = 'WLD' | 'NTD' | 'SAP' | 'EMR' | 'RBY' | 'AQM' | 'MRG' | 'OPA';
export type StoneCut = 'RND' | 'OV' | 'EMC' | 'PR' | 'HT' | 'MQ' | 'CU' | 'AS';
export type SettingStyle = 'CLW' | 'BEZ' | 'COL' | 'PAV' | 'CHN' | 'BAR';
export type Orientation = 'NS' | 'EW';
export type JewelryCategory = 'RG' | 'PD' | 'ER' | 'BR' | 'NK' | (string & {});
export type JewelryStyle = '5S' | 'SL' | 'ET' | 'SG' | 'LT' | 'MD' | 'ST' | 'DR' | 'HG' | 'TN' | 'STD' | (string & {});
export type ViewMode = 'front' | 'side' | 'body' | 'cad';
export type Currency = 'USD' | 'AUD' | 'GBP' | 'EUR' | 'INR' | 'AED';
export type OrderStage =
  | 'specs_locked'
  | 'cad_approval'
  | 'metal_casting'
  | 'stone_selection'
  | 'master_setting'
  | 'hand_polishing'
  | 'quality_control'
  | 'dispatched';

export type AccountTab = 'designs' | 'vault' | 'orders' | 'profile';

// ---------------------------------------------------------------
// SKU Config — the live state of a jewelry configuration
// ---------------------------------------------------------------
export interface JewelryConfig {
  category: JewelryCategory;
  style: JewelryStyle;
  setting: SettingStyle;
  cut: StoneCut;
  caratWeight: number; // e.g. 1.00
  metalPurity: MetalPurity;
  metalColor: MetalColor;
  stone: StoneType;
  orientation: Orientation;
  ringSize?: string; // e.g. "N", "O", "6.5"
  chainLength?: number; // inches: 16, 18, 20
  engraving?: string;
  stoneCount: number;
  quantity: number;
  authorHandle?: string;
}

// ---------------------------------------------------------------
// Category
// ---------------------------------------------------------------
export interface Category {
  id: string;
  name: string;
  slug: string;
  code: string;
  description?: string;
  accentColor: string;
  imageUrl?: string;
  isJewelry: boolean;
  supportsConfigurator: boolean;
  displayOrder: number;
  isActive: boolean;
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCategoryInput {
  name: string;
  slug?: string;
  code?: string;
  description?: string;
  accentColor?: string;
  imageUrl?: string;
  isJewelry?: boolean;
  supportsConfigurator?: boolean;
  displayOrder?: number;
  isActive?: boolean;
}

// ---------------------------------------------------------------
// Product / Catalog
// ---------------------------------------------------------------
export type ProductOptionInputType = 'dropdown' | 'pills' | 'text';

export interface ProductOption {
  id: string;
  name: string;
  type: ProductOptionInputType;
  choices?: string[];
  required: boolean;
  placeholder?: string;
}

export interface JewelryProduct {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  category: JewelryCategory;
  categoryId?: string | null;
  categoryRef?: Category | null;
  style: JewelryStyle;
  defaultConfig: JewelryConfig;
  price?: number;
  compareAtPrice?: number | null;
  baseCraftsmanshipFee: number; // USD (or base retail price for non-jewelry)
  availableMetals: MetalPurity[];
  availableMetalColors: MetalColor[];
  availableStones: StoneType[];
  availableCuts: StoneCut[];
  availableSettings: SettingStyle[];
  availableCaratWeights: number[];
  metalWeightGrams: number;
  isConfigurable?: boolean;
  sku?: string | null;
  stockQuantity?: number | null;
  specifications?: Record<string, string> | null;
  customOptions?: ProductOption[];
  studioImageUrl?: string | null;
  lifestyleImageUrl?: string | null;
  galleryImages?: string[];
  tags: string[];
  isNew?: boolean;
  isBestseller?: boolean;
  isReturnable?: boolean;
  isActive?: boolean;
  imagePlaceholderColor: string; // for SVG bg tint
}

// ---------------------------------------------------------------
// Cart
// ---------------------------------------------------------------
export interface CartItem {
  id: string; // unique cart item id
  productId: string;
  productName?: string;
  productSlug?: string;
  imageUrl?: string;
  isConfigurable?: boolean;
  isReturnable?: boolean;
  config: JewelryConfig;
  selectedOptions?: Record<string, string>;
  sku: string;
  priceUSD: number;
  quantity: number;
  engraving?: string;
  addedAt: string; // ISO
}

// ---------------------------------------------------------------
// Saved Design (My Designs)
// ---------------------------------------------------------------
export interface SavedDesign {
  id: string;
  productId: string;
  productName: string;
  config: JewelryConfig;
  sku: string;
  priceUSD: number;
  savedAt: string;
  authorHandle: string;
  shareUrl: string;
  notes?: string;
}

// ---------------------------------------------------------------
// Vault Item (purchased)
// ---------------------------------------------------------------
export interface VaultItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  sku: string;
  config: JewelryConfig;
  purchasedAt: string;
  priceUSD: number;
  certificateNumber: string;
  stoneGradingReport: DiamondGradingReport;
  insuranceValuation: number;
  resizingUsed: boolean;
  inspectionDue: string; // ISO date
}

export interface DiamondGradingReport {
  lab: 'IGI' | 'GIA' | 'GCAL';
  reportNumber: string;
  shape: StoneCut;
  caratWeight: number;
  color: string; // D, E, F, G etc
  clarity: string; // VVS1, VS2 etc
  cut: string; // Excellent, Very Good
  polish: string;
  symmetry: string;
  fluorescence: string;
  measurements: string; // "6.50 x 6.48 x 4.05 mm"
}

// ---------------------------------------------------------------
// Order & Payment Lifecycle
// ---------------------------------------------------------------
export type OrderStatus = 'PENDING_PAYMENT' | 'PLACED' | 'IN_PRODUCTION' | 'COMPLETED' | 'CANCELLED';
export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED';
export type PaymentMethod = 'RAZORPAY' | 'BNPL_INSTALLMENTS';

export interface PaymentTransaction {
  id: string;
  orderId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method?: string;
  errorCode?: string;
  errorDescription?: string;
  metadata?: any;
  createdAt: string;
  updatedAt: string;
}

export type ReturnStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'PICKUP_SCHEDULED'
  | 'PICKED_UP'
  | 'RECEIVED'
  | 'REFUNDED'
  | 'REJECTED';

export interface ReturnEmailLog {
  sentAt: string;
  type: 'CONFIRMATION' | 'UPDATE';
  status?: ReturnStatus;
  subject: string;
  message: string;
  recipient?: string | null;
  sent: boolean;
  storeEmailSent?: boolean;
  reason?: string | null;
  sentBy?: string;
}

export interface ReturnRequestItem {
  itemIndex?: number;
  itemId?: string;
  productId?: string;
  productName: string;
  sku?: string;
  quantity: number;
  priceUSD: number;
  selectedOptions?: Record<string, string>;
}

export interface ReturnRequest {
  id: string;
  returnNumber: string;
  orderId: string;
  orderNumber?: string | null;
  currency?: string;
  shippingAddress?: ShippingAddress | Address | Record<string, any> | null;
  userId?: string;
  user?: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  items: ReturnRequestItem[];
  reason: string;
  notes?: string | null;
  status: ReturnStatus;
  adminNotes?: string | null;
  emailLogs?: ReturnEmailLog[];
  createdAt: string;
  updatedAt: string;
}

export interface ShippingAddress {
  fullName: string;
  phone?: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  name?: string;
  line1?: string;
  line2?: string;
  postcode?: string;
  latitude?: number;
  longitude?: number;
  mapAddress?: string;
  googleMapsUrl?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  user?: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    authorHandle?: string | null;
    membershipTier?: string;
    createdAt?: string | null;
  } | null;
  items: CartItem[];
  totalUSD: number;
  totalAmount?: number;
  currency?: Currency | string;
  placedAt: string;
  estimatedCompletionDate: string;
  currentStage: OrderStage;
  stages: OrderStageRecord[];
  orderStatus?: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  shippingAddress: Address | ShippingAddress;
  orderNotes?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  refundId?: string;
  trackingNumber?: string;
  cadRenderApproved?: boolean;
  cadRenderUrl?: string;
  transactions?: PaymentTransaction[];
  returnRequests?: ReturnRequest[];
}

export interface CheckoutPayload {
  items: CartItem[];
  shippingAddress: ShippingAddress | Address;
  currency?: Currency | string;
  sizingKitVoucherCode?: string;
  orderNotes?: string;
  paymentMethod?: PaymentMethod;
}

export interface RazorpayVerificationPayload {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  method?: string;
}

export interface PaymentFailurePayload {
  orderId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  errorCode?: string;
  errorDescription?: string;
  metadata?: any;
}

export interface OrderStageRecord {
  stage: OrderStage;
  label: string;
  description: string;
  completedAt?: string;
  isPending: boolean;
  isActive: boolean;
  requiresApproval?: boolean;
}

export interface Address {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
}

// ---------------------------------------------------------------
// User Profile
// ---------------------------------------------------------------
export interface FingerSizeEntry {
  hand: 'left' | 'right';
  finger: 'pinky' | 'ring' | 'middle' | 'index' | 'thumb';
  size: string; // e.g. "N", "L½", "6.5"
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  authorHandle: string;
  avatarInitials: string;
  fingerSizes: FingerSizeEntry[];
  preferredChainLengths: number[];
  sizingKitVoucherCode?: string;
  sizingKitRedeemed: boolean;
  memberSince: string;
}

// ---------------------------------------------------------------
// Community Design (Authored By You carousel)
// ---------------------------------------------------------------
export interface CommunityDesign {
  id: string;
  authorHandle: string;
  timestamp: string;
  sku: string;
  config: JewelryConfig;
  description: string;
  likes: number;
  productId: string;
  accentColor: string;
}

// ---------------------------------------------------------------
// Press / Editorial
// ---------------------------------------------------------------
export interface PressQuote {
  publication: string;
  quote: string;
  year: number;
}

// ---------------------------------------------------------------
// Pricing rates
// ---------------------------------------------------------------
export interface PricingRates {
  metalPurityRate: Record<MetalPurity, number>; // USD per gram
  metalColorPremium: Record<MetalColor, number>; // multiplier
  stoneTypeRate: Record<StoneType, number>; // USD per carat
  cutPremiumMultiplier: Record<StoneCut, number>; // multiplier
}

export interface CurrencyRate {
  code: Currency;
  symbol: string;
  name: string;
  rateFromUSD: number;
}

// ---------------------------------------------------------------
// Authentication Types
// ---------------------------------------------------------------
export type MembershipTier = 'Private Client' | 'Collector' | 'Founding Author';

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  authorHandle: string;       // e.g. "@indiemoxley"
  avatarUrl?: string;
  membershipTier: MembershipTier;
  role: 'customer' | 'admin'; // RBAC role
  sizingKitVoucherCode?: string; // e.g. "HEIREST-KIT-19"
  sizingKitRedeemed?: boolean;
  savedSizes?: FingerSizeEntry[];
  createdAt: string; // ISO
}

// ---------------------------------------------------------------
// Admin — CMS Settings
// ---------------------------------------------------------------
export interface CmsSettings {
  announcementBarVisible: boolean;
  announcementBarText: string;
  sizingKitPrice: number;
  heroHeadline: string;
  heroSubheadline: string;
  heroMediaUrl: string;
}

// ---------------------------------------------------------------
// Admin — Product Input (for create / edit in CatalogManager)
// ---------------------------------------------------------------
export interface AdminProductInput {
  name: string;
  slug: string;
  category: JewelryCategory;
  categoryId?: string;
  style?: JewelryStyle;
  shortDescription: string;
  price?: number;
  compareAtPrice?: number | null;
  baseCraftsmanshipFee: number;
  metalWeightGrams?: number;
  availableMetals?: MetalPurity[];
  availableMetalColors?: MetalColor[];
  availableStones?: StoneType[];
  availableCuts?: StoneCut[];
  availableSettings?: SettingStyle[];
  availableCaratWeights?: number[];
  isConfigurable?: boolean;
  sku?: string;
  stockQuantity?: number | null;
  specifications?: Record<string, string> | null;
  customOptions?: ProductOption[];
  imagePlaceholderColor: string;
  studioImageUrl?: string;
  lifestyleImageUrl?: string;
  galleryImages?: string[];
  isActive: boolean;
  isNew?: boolean;
  isBestseller?: boolean;
  isReturnable?: boolean;
  tags: string[];
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken?: string;
}

export interface LoginPayload {
  email: string;
  password?: string;
  otpCode?: string;
}

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  authorHandle?: string;
  newsletterOptIn?: boolean;
}
