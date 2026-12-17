-- seed.sql
-- Demo seed data centered around Mysuru (ATME / city center) for FreeFlow Hackathon demos.

INSERT INTO public.critical_zones (name, zone_type, geom, radius_m)
VALUES
  ('K.R. Hospital Mysuru', 'hospital', ST_SetSRID(ST_MakePoint(76.6496, 12.3133), 4326)::geography, 350),
  ('Apollo BGS Hospital', 'hospital', ST_SetSRID(ST_MakePoint(76.6317, 12.2974), 4326)::geography, 350)
ON CONFLICT DO NOTHING;

INSERT INTO public.shops (name, geom, offer, radius_m, active)
VALUES
  ('Malgudi Filter Coffee', ST_SetSRID(ST_MakePoint(76.6455, 12.3095), 4326)::geography, '15% off on filter coffee for FreeFlow clean-route commuters', 750, true),
  ('Devaraja Fresh Mart', ST_SetSRID(ST_MakePoint(76.6512, 12.3106), 4326)::geography, 'Free reusable tote on purchases above Rs. 299', 600, true)
ON CONFLICT DO NOTHING;

INSERT INTO public.reports (
  image_url,
  geom,
  gps_accuracy,
  category,
  type,
  severity,
  is_real,
  ai_description,
  road_factor,
  department,
  status
)
VALUES
  (
    'https://placehold.co/640x480/1e293b/ffffff?text=Fallen+Tree+Demo',
    ST_SetSRID(ST_MakePoint(76.6488, 12.3125), 4326)::geography,
    12.5,
    'fallen_tree',
    'blockage',
    4,
    true,
    'Fallen tree branches obstructing one lane near hospital corridor.',
    1.5,
    'Parks/Horticulture',
    'open'
  ),
  (
    'https://placehold.co/640x480/334155/ffffff?text=Drainage+Overflow+Demo',
    ST_SetSRID(ST_MakePoint(76.6410, 12.3052), 4326)::geography,
    18.0,
    'drainage',
    'cleanliness',
    3,
    true,
    'Blocked stormwater drain causing waterlogging and litter buildup.',
    1.2,
    'Sanitation',
    'assigned'
  )
ON CONFLICT DO NOTHING;
