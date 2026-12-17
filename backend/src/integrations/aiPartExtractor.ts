const KNOWN_BRANDS = [
  'SKF', 'FAG', 'NSK', 'NTN', 'TIMKEN', 'SCHAEFFLER', 'SIEMENS', 'ABB', 'SCHNEIDER',
  'BOSCH', 'FESTO', 'SMC', 'NORGREN', 'PARKER', 'EATON', 'DANFOSS', 'YASKAWA',
  'MITSUBISHI', 'OMRON', 'KEYENCE', 'SICK', 'IFM', 'TURCK', 'BAUMER', 'BALDR',
];

const PART_KEYWORDS: Record<string, string> = {
  bearing: 'bearings',
  ball: 'bearings',
  roller: 'bearings',
  belt: 'belts_chains',
  chain: 'belts_chains',
  timing: 'belts_chains',
  'v-belt': 'belts_chains',
  'v belt': 'belts_chains',
  motor: 'motors',
  pump: 'pumps',
  valve: 'valves',
  solenoid: 'valves',
  sensor: 'sensors',
  proximity: 'sensors',
  photoelectric: 'sensors',
  encoder: 'sensors',
  hydraulic: 'hydraulics',
  pneumatic: 'pneumatics',
  cylinder: 'pneumatics',
  filter: 'fasteners',
  seal: 'fasteners',
  gasket: 'fasteners',
  fastener: 'fasteners',
  bolt: 'fasteners',
  nut: 'fasteners',
  electrical: 'electrical',
  relay: 'electrical',
  contactor: 'electrical',
  breaker: 'electrical',
  other: 'other',
};

// Hindi/Hinglish urgency markers
const URGENCY_MARKERS: Record<string, 'normal' | 'urgent' | 'production_stopping'> = {
  urgent: 'urgent',
  immediately: 'urgent',
  turant: 'urgent',
  jaldi: 'urgent',
  emergency: 'production_stopping',
  line: 'production_stopping',
  stopped: 'production_stopping',
  halt: 'production_stopping',
  band: 'production_stopping',
  chahiye: 'urgent',
  zaruri: 'urgent',
  asap: 'urgent',
};

export interface ExtractedPartSpec {
  suggestedPartNumber: string | null;
  suggestedBrand: string | null;
  suggestedCategory: string;
  suggestedQuantity: number;
  suggestedUrgency: 'normal' | 'urgent' | 'production_stopping';
  extractedText: string;
  confidenceNote: string;
  requiresHumanVerification: boolean;
}

function findBrand(text: string): string | null {
  const upper = text.toUpperCase();
  for (const brand of KNOWN_BRANDS) {
    if (upper.includes(brand)) return brand;
  }
  return null;
}

function findPartNumber(text: string): string | null {
  const upper = text.toUpperCase();
  const patterns = [
    /\b([A-Z]{1,4}[- ]?\d{2,5}[A-Z]?)\b/,           // SKF6205, 6205-2RS, NU308
    /\b(\d{3,5}[- ]?[A-Z]{1,3})\b/,                  // 6205 ZZ, 6308 C3
    /\b([A-Z]{2,4}[- ]?\d{2,6})\b/,                  // 6205
  ];
  for (const pattern of patterns) {
    const match = upper.match(pattern);
    if (match) return match[1].replace(/\s/g, '');
  }
  return null;
}

function findCategory(text: string): string {
  const lower = text.toLowerCase();
  for (const [keyword, category] of Object.entries(PART_KEYWORDS)) {
    if (lower.includes(keyword)) return category;
  }
  return 'other';
}

function findQuantity(text: string): number {
  const lower = text.toLowerCase();
  const qtyMatch = lower.match(/(\d+)\s*(no|nos|pcs|pieces|units|quantity|qty|bearing|belts?)/);
  if (qtyMatch) return Math.max(1, parseInt(qtyMatch[1], 10));
  return 1;
}

function findUrgency(text: string): 'normal' | 'urgent' | 'production_stopping' {
  const lower = text.toLowerCase();
  let result: 'normal' | 'urgent' | 'production_stopping' = 'normal';
  for (const [marker, urgency] of Object.entries(URGENCY_MARKERS)) {
    if (lower.includes(marker)) {
      if (urgency === 'production_stopping') return 'production_stopping';
      if (urgency === 'urgent') result = 'urgent';
    }
  }
  return result;
}

export function extractPartSpecs(inputText: string): ExtractedPartSpec {
  const extractedText = inputText.trim().slice(0, 500);
  const suggestedBrand = findBrand(inputText);
  const suggestedPartNumber = findPartNumber(inputText);
  const suggestedCategory = findCategory(inputText);
  const suggestedQuantity = findQuantity(inputText);
  const suggestedUrgency = findUrgency(inputText);

  const hasPart = Boolean(suggestedPartNumber || suggestedCategory !== 'other');
  const hasBrand = Boolean(suggestedBrand);

  return {
    suggestedPartNumber,
    suggestedBrand,
    suggestedCategory,
    suggestedQuantity,
    suggestedUrgency,
    extractedText,
    confidenceNote: hasPart
      ? 'AI-extracted from your voice note / photo. Verify part number and specs before broadcasting.'
      : 'Could not confidently identify a part. Please enter details manually.',
    requiresHumanVerification: !hasPart || !hasBrand,
  };
}
