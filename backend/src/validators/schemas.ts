import { z } from 'zod';

export const PART_CATEGORIES = [
  'bearings', 'belts_chains', 'motors', 'valves', 'sensors',
  'pumps', 'hydraulics', 'pneumatics', 'electrical', 'fasteners', 'other',
] as const;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().min(10).max(16),
  password: z.string().min(8).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/),
  role: z.enum(['factory', 'supplier', 'driver']),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const createOrganisationSchema = z.object({
  name: z.string().trim().min(2).max(150),
  type: z.enum(['factory', 'supplier']),
  gstNumber: z.string().trim().max(15).optional().nullable(),
  businessRegNumber: z.string().trim().max(50).optional().nullable(),
  industrySector: z.string().trim().max(100).optional().nullable(),
  contactEmail: z.string().trim().email(),
  contactPhone: z.string().trim().min(10).max(16),
  addressLine1: z.string().trim().min(2),
  addressLine2: z.string().trim().optional().default(''),
  city: z.string().trim().min(2),
  industrialZone: z.string().trim().optional().default(''),
  state: z.string().trim().min(2),
  postalCode: z.string().trim().min(4),
  country: z.string().trim().default('IN'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  verificationDocs: z.array(z.object({ docType: z.string(), fileUrl: z.string().url() })).default([]),
});

export const createListingSchema = z.object({
  title: z.string().trim().min(3).max(180),
  partNumber: z.string().trim().min(2).max(64),
  alternatePartNumbers: z.array(z.string().trim()).default([]),
  brand: z.string().trim().min(1).max(80),
  category: z.enum(PART_CATEGORIES),
  condition: z.enum(['new', 'refurbished', 'surplus_oem']).default('new'),
  description: z.string().max(2000).default(''),
  specifications: z.record(z.string()).default({}),
  images: z.array(z.string().url()).max(5).default([]),
  unitPrice: z.number().min(0),
  stockQuantity: z.number().int().min(0),
  minOrderQuantity: z.number().int().min(1).default(1),
  packageWeightKg: z.number().positive().max(5000),
  packageLengthCm: z.number().positive(),
  packageWidthCm: z.number().positive(),
  packageHeightCm: z.number().positive(),
});

export const updateListingSchema = createListingSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createRequestSchema = z.object({
  partTitle: z.string().trim().min(3).max(180),
  partNumber: z.string().trim().max(64).optional().nullable(),
  brandPreference: z.string().trim().max(80).optional().nullable(),
  allowEquivalent: z.boolean().default(true),
  category: z.enum(PART_CATEGORIES),
  quantity: z.number().int().min(1),
  urgency: z.enum(['normal', 'urgent', 'production_stopping']).default('normal'),
  requiredBy: z.string(),
  maxBudgetPerUnit: z.number().min(0).optional().nullable(),
  description: z.string().max(2000).default(''),
  searchRadiusKm: z.number().min(5).max(250).default(50),
});

export const createSosBroadcastSchema = z.object({
  partTitle: z.string().trim().min(3).max(180),
  partNumber: z.string().trim().max(64).optional().nullable(),
  brandPreference: z.string().trim().max(80).optional().nullable(),
  category: z.enum(PART_CATEGORIES),
  quantity: z.number().int().min(1).default(1),
  urgency: z.enum(['normal', 'urgent', 'production_stopping']).default('production_stopping'),
  estimatedDowntimeCostPerHour: z.number().min(0).default(0),
  aiExtractedSpecs: z.record(z.string()).default({}),
  ocrExtractedText: z.string().max(5000).default(''),
  images: z.array(z.string().url()).max(5).default([]),
  voiceNoteUrl: z.string().url().optional().nullable(),
  searchRadiusKm: z.number().min(1).max(50).default(10),
});

export const respondToSosSchema = z.object({
  responseType: z.enum(['yes_have_it', 'no_dont_have_it']),
  estimatedPrice: z.number().min(0).optional().nullable(),
  availableQuantity: z.number().int().min(0).optional().nullable(),
  canLendBorrow: z.boolean().default(false),
  message: z.string().max(1000).default(''),
});

export const blastSosSchema = z.object({
  searchRadiusKm: z.number().min(1).max(50).default(10),
  includeDealers: z.boolean().default(true),
  includeRepairShops: z.boolean().default(true),
});

export const submitQuotationSchema = z.object({
  supplierListingId: z.string().uuid().optional().nullable(),
  offeredPartTitle: z.string().trim().min(3).max(180),
  offeredPartNumber: z.string().trim().min(1).max(64),
  offeredBrand: z.string().trim().min(1).max(80),
  isAlternativePart: z.boolean().default(false),
  unitPrice: z.number().min(0),
  quantityAvailable: z.number().int().min(1),
  estimatedPrepMinutes: z.number().int().min(5).default(30),
  estimatedPackageWeightKg: z.number().positive(),
  estimatedDimensionsCm: z.object({
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  notes: z.string().max(1000).default(''),
  validUntil: z.string(),
});
