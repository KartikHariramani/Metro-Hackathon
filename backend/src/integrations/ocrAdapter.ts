const KNOWN_BRANDS = ['SKF', 'FAG', 'NSK', 'NTN', 'TIMKEN', 'SIEMENS', 'ABB', 'SCHNEIDER', 'BOSCH', 'FESTO', 'SMC'];

export async function extractNameplateInfo(fileBuffer: Buffer, originalName: string) {
  const asciiSample = fileBuffer.toString('utf8', 0, Math.min(fileBuffer.length, 512)).replace(/[^\x20-\x7E]/g, ' ');
  const combined = `${originalName} ${asciiSample}`.toUpperCase();
  const partMatch = combined.match(/\b([A-Z0-9]{2,6}[-_]?[A-Z0-9]{2,8})\b/);
  const brandMatch = KNOWN_BRANDS.find((b) => combined.includes(b)) ?? null;

  return {
    extractedText: combined.trim().slice(0, 200),
    suggestedPartNumber: partMatch ? partMatch[1] : null,
    suggestedBrand: brandMatch,
    requiresHumanVerification: true,
    confidenceNote: 'OCR suggestion only. Verify part number and technical specs before ordering.',
  };
}
