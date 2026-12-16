export type UserRole = 'factory' | 'supplier' | 'driver' | 'admin';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'suspended';
export type UrgencyLevel = 'normal' | 'urgent' | 'production_stopping';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  organisation_id: string | null;
  org_role: string | null;
  verification_status: VerificationStatus;
}

export interface Organisation {
  id: string;
  name: string;
  type: 'factory' | 'supplier';
  city: string;
  industrial_zone?: string;
  verification_status: VerificationStatus;
}

export interface SupplierListing {
  id: string;
  title: string;
  part_number: string;
  brand: string;
  category: string;
  condition: string;
  unit_price: number;
  stock_quantity: number;
  package_weight_kg: number;
  last_stock_confirmed_at: string;
  freshnessStatus?: 'fresh' | 'aging' | 'stale';
  distanceKm?: number | null;
  organisations?: { name: string; city: string; industrial_zone?: string };
}

export interface PartRequest {
  id: string;
  request_number: string;
  part_title: string;
  part_number?: string;
  category: string;
  quantity: number;
  urgency: UrgencyLevel;
  required_by: string;
  status: string;
  quotation_count: number;
}

export interface Quotation {
  id: string;
  part_request_id: string;
  offered_part_title: string;
  offered_part_number: string;
  offered_brand: string;
  unit_price: number;
  quantity_available: number;
  estimated_prep_minutes: number;
  status: string;
  organisations?: { name: string; city: string; avg_rating: number };
}

export interface Order {
  id: string;
  order_number: string;
  item_snapshot: {
    title: string;
    partNumber: string;
    quantity: number;
    unitPrice: number;
  };
  pricing: { totalAmount: number };
  urgency: UrgencyLevel;
  status: string;
  created_at: string;
}

export interface DriverProfile {
  id: string;
  vehicle_type: string;
  vehicle_registration_no: string;
  max_weight_kg: number;
  verification_status: VerificationStatus;
  rating_avg: number;
  completed_deliveries_count: number;
  total_earnings: number;
}

export interface DeliveryOfferItem {
  deliveryId: string;
  orderId: string;
  pickupZoneLabel: string;
  dropoffZoneLabel: string;
  packageWeightKg: number;
  offer: {
    driverRouteId: string;
    detourKm: number;
    additionalMinutes: number;
    payoutAmount: number;
  };
}
