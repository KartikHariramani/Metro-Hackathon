import '../config/env';
import { supabaseAdmin, isSupabaseConfigured } from '../config/supabase';
import { computeRouteBoundingBox } from '../utils/geo';

async function ensureUser(params: {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: 'factory' | 'supplier' | 'driver' | 'admin';
}) {
  const { data: existingProfile } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('email', params.email)
    .maybeSingle();

  if (existingProfile?.id) {
    return existingProfile.id as string;
  }

  const { data: authRes, error: authErr } = await supabaseAdmin.auth.admin.createUser({
    email: params.email,
    password: params.password,
    email_confirm: true,
    user_metadata: { full_name: params.fullName, role: params.role },
  });

  if (authErr || !authRes.user) {
    throw new Error(`Failed to create auth user ${params.email}: ${authErr?.message}`);
  }

  const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
    id: authRes.user.id,
    full_name: params.fullName,
    email: params.email,
    phone: params.phone,
    role: params.role,
    verification_status: 'verified',
  });

  if (profErr) {
    throw new Error(`Failed to create profile ${params.email}: ${profErr.message}`);
  }

  return authRes.user.id;
}

async function main() {
  if (!isSupabaseConfigured()) {
    console.error('❌ Supabase is not configured. Copy backend/.env.example to backend/.env and add your SUPABASE_URL & keys.');
    process.exit(1);
  }

  console.log('🌱 Seeding UdyogMitra real-world Nagpur MIDC demo data...');

  const adminId = await ensureUser({
    email: 'admin@udyogmitra.in',
    password: 'Password123!',
    fullName: 'Platform Admin',
    phone: '+919823000001',
    role: 'admin',
  });

  const factoryUserId = await ensureUser({
    email: 'factory@udyogmitra.in',
    password: 'Password123!',
    fullName: 'Rohan Deshmukh',
    phone: '+919823000002',
    role: 'factory',
  });

  const supplier1UserId = await ensureUser({
    email: 'supplier1@udyogmitra.in',
    password: 'Password123!',
    fullName: 'Vikram Kulkarni',
    phone: '+919823000003',
    role: 'supplier',
  });

  const supplier2UserId = await ensureUser({
    email: 'supplier2@udyogmitra.in',
    password: 'Password123!',
    fullName: 'Sneha Joshi',
    phone: '+919823000004',
    role: 'supplier',
  });

  const driverUserId = await ensureUser({
    email: 'driver@udyogmitra.in',
    password: 'Password123!',
    fullName: 'Suresh Patidar',
    phone: '+919823000005',
    role: 'driver',
  });

  // Seed Factory Organisation (MIHAN SEZ, Nagpur)
  const { data: existingFactory } = await supabaseAdmin
    .from('organisations')
    .select('id')
    .eq('contact_email', 'plant@mihanprecision.in')
    .maybeSingle();

  let factoryOrgId = existingFactory?.id as string | undefined;
  if (!factoryOrgId) {
    const { data: org, error } = await supabaseAdmin
      .from('organisations')
      .insert({
        name: 'MIHAN Precision Forgings Pvt Ltd',
        type: 'factory',
        gst_number: '27AABCM1234F1Z5',
        industry_sector: 'Automotive & Forging',
        contact_email: 'plant@mihanprecision.in',
        contact_phone: '+919823000002',
        address_line1: 'Plot D-14, MIHAN SEZ',
        city: 'Nagpur',
        industrial_zone: 'MIHAN',
        state: 'Maharashtra',
        postal_code: '441108',
        lat: 21.0598,
        lng: 79.0432,
        verification_status: 'verified',
        verified_by: adminId,
        verified_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error) throw error;
    factoryOrgId = org.id;
  }
  await supabaseAdmin
    .from('profiles')
    .update({ organisation_id: factoryOrgId, org_role: 'owner', verification_status: 'verified' })
    .eq('id', factoryUserId);

  // Seed Supplier 1 (Hingna MIDC)
  const { data: existingSup1 } = await supabaseAdmin
    .from('organisations')
    .select('id')
    .eq('contact_email', 'sales@hingnabearings.in')
    .maybeSingle();

  let sup1Id = existingSup1?.id as string | undefined;
  if (!sup1Id) {
    const { data: org, error } = await supabaseAdmin
      .from('organisations')
      .insert({
        name: 'Vidarbha Bearings & Drives',
        type: 'supplier',
        gst_number: '27AABCV5678K1Z2',
        industry_sector: 'Bearings & Power Transmission',
        contact_email: 'sales@hingnabearings.in',
        contact_phone: '+919823000003',
        address_line1: 'Gala 8, Hingna MIDC',
        city: 'Nagpur',
        industrial_zone: 'Hingna MIDC',
        state: 'Maharashtra',
        postal_code: '440016',
        lat: 21.1122,
        lng: 79.0011,
        verification_status: 'verified',
        avg_rating: 4.9,
        fulfilment_rate_pct: 98.5,
        verified_by: adminId,
        verified_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error) throw error;
    sup1Id = org.id;
  }
  await supabaseAdmin
    .from('profiles')
    .update({ organisation_id: sup1Id, org_role: 'owner', verification_status: 'verified' })
    .eq('id', supplier1UserId);

  // Seed Supplier 2 (Butibori MIDC)
  const { data: existingSup2 } = await supabaseAdmin
    .from('organisations')
    .select('id')
    .eq('contact_email', 'dispatch@butiboriautomation.in')
    .maybeSingle();

  let sup2Id = existingSup2?.id as string | undefined;
  if (!sup2Id) {
    const { data: org, error } = await supabaseAdmin
      .from('organisations')
      .insert({
        name: 'Butibori Hydraulics & Automation',
        type: 'supplier',
        gst_number: '27AABCB9012M1Z8',
        industry_sector: 'Hydraulics & Sensors',
        contact_email: 'dispatch@butiboriautomation.in',
        contact_phone: '+919823000004',
        address_line1: 'Plot B-22, Butibori MIDC',
        city: 'Nagpur',
        industrial_zone: 'Butibori MIDC',
        state: 'Maharashtra',
        postal_code: '441122',
        lat: 20.9315,
        lng: 79.0035,
        verification_status: 'verified',
        avg_rating: 4.75,
        fulfilment_rate_pct: 96.0,
        verified_by: adminId,
        verified_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error) throw error;
    sup2Id = org.id;
  }
  await supabaseAdmin
    .from('profiles')
    .update({ organisation_id: sup2Id, org_role: 'owner', verification_status: 'verified' })
    .eq('id', supplier2UserId);

  // Seed Real-World Spare-Part Listings
  const listingsToSeed = [
    {
      supplier_org_id: sup1Id,
      created_by: supplier1UserId,
      title: 'SKF 6205-2RS Deep Groove Ball Bearing',
      part_number: '6205-2RS',
      alternate_part_numbers: ['6205-2RSH', '6205-DDU'],
      brand: 'SKF',
      category: 'bearings',
      condition: 'new',
      description: 'Sealed deep groove ball bearing 25x52x15mm for industrial motors and conveyors.',
      unit_price: 420,
      stock_quantity: 48,
      package_weight_kg: 0.35,
      package_length_cm: 10,
      package_width_cm: 10,
      package_height_cm: 6,
      lat: 21.1122,
      lng: 79.0011,
    },
    {
      supplier_org_id: sup1Id,
      created_by: supplier1UserId,
      title: 'Fenner B-54 V-Belt Classical Power Transmission',
      part_number: 'B54-FENNER',
      alternate_part_numbers: ['B-54', '17X1370'],
      brand: 'Fenner',
      category: 'belts_chains',
      condition: 'new',
      description: 'Heat & oil resistant industrial V-belt for compressor and lathe drives.',
      unit_price: 310,
      stock_quantity: 30,
      package_weight_kg: 0.6,
      package_length_cm: 35,
      package_width_cm: 35,
      package_height_cm: 5,
      lat: 21.1122,
      lng: 79.0011,
    },
    {
      supplier_org_id: sup1Id,
      created_by: supplier1UserId,
      title: 'Siemens 3-Phase Induction Motor 5HP 1440RPM',
      part_number: '1LE7501-1BB22',
      alternate_part_numbers: ['ABB-M2BAX-112M'],
      brand: 'Siemens',
      category: 'motors',
      condition: 'new',
      description: 'IE2 efficiency foot-mounted 5HP 415V industrial induction motor.',
      unit_price: 18500,
      stock_quantity: 4,
      package_weight_kg: 34,
      package_length_cm: 45,
      package_width_cm: 32,
      package_height_cm: 32,
      lat: 21.1122,
      lng: 79.0011,
    },
    {
      supplier_org_id: sup2Id,
      created_by: supplier2UserId,
      title: 'Festo 5/2 Solenoid Directional Control Valve 24V DC',
      part_number: 'VUVS-L25-M52-AD-G14',
      alternate_part_numbers: ['SMC-SY5120-5LZD'],
      brand: 'Festo',
      category: 'valves',
      condition: 'new',
      description: 'G1/4 pneumatic solenoid valve with manual override for CNC clamping.',
      unit_price: 3250,
      stock_quantity: 14,
      package_weight_kg: 0.85,
      package_length_cm: 18,
      package_width_cm: 10,
      package_height_cm: 8,
      lat: 20.9315,
      lng: 79.0035,
    },
    {
      supplier_org_id: sup2Id,
      created_by: supplier2UserId,
      title: 'Omron Inductive Proximity Sensor M12 PNP NO',
      part_number: 'E2E-X3D1-N',
      alternate_part_numbers: ['SICK-IME12-04BPSZC0S'],
      brand: 'Omron',
      category: 'sensors',
      condition: 'new',
      description: 'Shielded M12 4mm sensing distance inductive proximity switch for PLC lines.',
      unit_price: 980,
      stock_quantity: 25,
      package_weight_kg: 0.15,
      package_length_cm: 12,
      package_width_cm: 8,
      package_height_cm: 4,
      lat: 20.9315,
      lng: 79.0035,
    },
    {
      supplier_org_id: sup2Id,
      created_by: supplier2UserId,
      title: 'Bosch Rexroth Hydraulic Gear Pump 16cc',
      part_number: '0510625022',
      alternate_part_numbers: ['AZPF-12-016'],
      brand: 'Bosch',
      category: 'pumps',
      condition: 'surplus_oem',
      description: 'High-pressure external gear pump for hydraulic press power packs.',
      unit_price: 11400,
      stock_quantity: 3,
      package_weight_kg: 5.2,
      package_length_cm: 24,
      package_width_cm: 18,
      package_height_cm: 18,
      lat: 20.9315,
      lng: 79.0035,
    },
  ];

  for (const item of listingsToSeed) {
    const { data: exists } = await supabaseAdmin
      .from('supplier_listings')
      .select('id')
      .eq('part_number', item.part_number)
      .eq('supplier_org_id', item.supplier_org_id)
      .maybeSingle();

    if (!exists) {
      const { error } = await supabaseAdmin.from('supplier_listings').insert({
        ...item,
        is_active: true,
        moderation_status: 'approved',
        last_stock_confirmed_at: new Date().toISOString(),
      });
      if (error) throw error;
    }
  }

  // Seed Driver Profile & Active Corridor Route (Hingna MIDC -> Butibori MIDC)
  const { data: existingDrv } = await supabaseAdmin
    .from('drivers')
    .select('id')
    .eq('user_id', driverUserId)
    .maybeSingle();

  let driverId = existingDrv?.id as string | undefined;
  if (!driverId) {
    const { data: drv, error } = await supabaseAdmin
      .from('drivers')
      .insert({
        user_id: driverUserId,
        vehicle_type: 'pickup_van',
        vehicle_registration_no: 'MH31CD4829',
        license_number: 'MH3120180045123',
        license_expiry: '2030-12-31',
        max_weight_kg: 500,
        max_volume_cm3: 2000000,
        verification_status: 'verified',
        is_available: true,
        verified_by: adminId,
        verified_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error) throw error;
    driverId = drv.id;
  }

  const { data: existingRoute } = await supabaseAdmin
    .from('driver_routes')
    .select('id')
    .eq('driver_id', driverId)
    .eq('status', 'scheduled')
    .maybeSingle();

  if (!existingRoute) {
    const originCoords: [number, number] = [78.995, 21.105];
    const destCoords: [number, number] = [79.002, 20.93];
    await supabaseAdmin.from('driver_routes').insert({
      driver_id: driverId,
      origin_address: 'Hingna MIDC, Nagpur',
      origin_lat: originCoords[1],
      origin_lng: originCoords[0],
      destination_address: 'Butibori MIDC via MIHAN, Nagpur',
      destination_lat: destCoords[1],
      destination_lng: destCoords[0],
      route_bbox: computeRouteBoundingBox(originCoords, destCoords),
      departure_time: new Date(Date.now() + 15 * 60000).toISOString(),
      estimated_arrival_time: new Date(Date.now() + 150 * 60000).toISOString(),
      max_detour_km: 15,
      available_weight_kg: 400,
      available_volume_cm3: 1500000,
      status: 'scheduled',
    });
  }

  console.log('✅ Seed complete!');
  console.log('   Demo logins (password: Password123!):');
  console.log('   - Factory:  factory@udyogmitra.in');
  console.log('   - Supplier: supplier1@udyogmitra.in / supplier2@udyogmitra.in');
  console.log('   - Driver:   driver@udyogmitra.in');
  console.log('   - Admin:    admin@udyogmitra.in');
}

main().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
