-- V5__outbox_dlq_and_operational_seeds.sql
-- Adds outbox DLQ retry tracking columns, branch columns needed for queries/RLS,
-- and populates operational domain tables (routes, vehicles, trips, seats, fares, parcels, employees, cash shifts, fiscal period).

ALTER TABLE IF EXISTS outbox.event_outbox ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS outbox.event_outbox ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp();
ALTER TABLE IF EXISTS outbox.event_outbox ADD COLUMN IF NOT EXISTS dlq_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS outbox.event_outbox ADD COLUMN IF NOT EXISTS last_error TEXT;

-- 1. Operational Stops & Corridors (M03)
INSERT INTO routes.stop (id, code, name, terminal_id, location, pickup_allowed, dropoff_allowed, status)
VALUES
  ('40000000-0000-0000-0000-000000000001', 'STP-YAO', 'Yaoundé Mvan Terminal', '10000000-0000-0000-0000-000000000001', '3.8167,11.5167', true, true, 'ACTIVE'),
  ('40000000-0000-0000-0000-000000000002', 'STP-DLA', 'Douala Akwa Terminal', '10000000-0000-0000-0000-000000000002', '4.0511,9.7679', true, true, 'ACTIVE'),
  ('40000000-0000-0000-0000-000000000003', 'STP-BAF', 'Bafoussam Central', '10000000-0000-0000-0000-000000000003', '5.4777,10.4176', true, true, 'ACTIVE'),
  ('40000000-0000-0000-0000-000000000004', 'STP-KBI', 'Kribi Coastal Terminal', '10000000-0000-0000-0000-000000000005', '2.9373,9.9077', true, true, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO routes.route (id, code, name, origin_stop_id, destination_stop_id, status)
VALUES
  ('41000000-0000-0000-0000-000000000001', 'YAO-DLA', 'Yaoundé Mvan — Douala Akwa Express', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 'PUBLISHED'),
  ('41000000-0000-0000-0000-000000000002', 'DLA-BAF', 'Douala Akwa — Bafoussam Central', '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'PUBLISHED'),
  ('41000000-0000-0000-0000-000000000003', 'YAO-KBI', 'Yaoundé Mvan — Kribi Coastal', '40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000004', 'PUBLISHED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO routes.route_version (id, route_id, valid_from, shape, distance_m, status)
VALUES
  ('42000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', now() - interval '30 days', 'RN3-EXPRESS', 245000, 'PUBLISHED'),
  ('42000000-0000-0000-0000-000000000002', '41000000-0000-0000-0000-000000000002', now() - interval '30 days', 'RN5-WEST', 280000, 'PUBLISHED'),
  ('42000000-0000-0000-0000-000000000003', '41000000-0000-0000-0000-000000000003', now() - interval '30 days', 'EDEA-KRIBI', 292000, 'PUBLISHED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO pricing.fare_table (id, route_version_id, board_seq, alight_seq, service_class, passenger_category, currency, base_minor, valid_from, status)
VALUES
  ('43000000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-000000000001', 1, 2, 'VIP', 'ADULT', 'XAF', 7500, now() - interval '30 days', 'ACTIVE'),
  ('43000000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-000000000001', 1, 2, 'STANDARD', 'ADULT', 'XAF', 5000, now() - interval '30 days', 'ACTIVE'),
  ('43000000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-000000000002', 1, 2, 'VIP', 'ADULT', 'XAF', 5500, now() - interval '30 days', 'ACTIVE'),
  ('43000000-0000-0000-0000-000000000004', '42000000-0000-0000-0000-000000000003', 1, 2, 'VIP', 'ADULT', 'XAF', 6000, now() - interval '30 days', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 2. Fleet Vehicles, Trips & Concurrency-Protected Trip Seats (M04, M05, M06)
INSERT INTO fleet.vehicle (id, fleet_code, plate, vin, make, model, year, vehicle_type, home_branch_id, ownership, seat_capacity, payload_kg, odometer_km, status)
VALUES
  ('50000000-0000-0000-0000-000000000001', 'BUS-CM-01', 'LT-402-CM', 'VINCM20250001', 'Yutong', 'ZK6122H9 VIP', 2024, 'COACH_VIP', '10000000-0000-0000-0000-000000000001', 'OWNED', 52, 4500.00, 118420, 'ACTIVE'),
  ('50000000-0000-0000-0000-000000000002', 'BUS-CM-02', 'CE-881-DX', 'VINCM20250002', 'Mercedes-Benz', 'Tourismo 16RHD', 2023, 'COACH_STD', '10000000-0000-0000-0000-000000000002', 'OWNED', 65, 5200.00, 164200, 'ACTIVE'),
  ('50000000-0000-0000-0000-000000000003', 'BUS-CM-03', 'LT-914-AB', 'VINCM20250003', 'King Long', 'XMQ6127', 2022, 'COACH_STD', '10000000-0000-0000-0000-000000000001', 'OWNED', 58, 4200.00, 211050, 'MAINTENANCE_HOLD')
ON CONFLICT (id) DO NOTHING;

INSERT INTO seats.seat_layout (id, code, vehicle_type, deck_count, status)
VALUES ('51000000-0000-0000-0000-000000000001', 'LAY-VIP-52', 'COACH_VIP', 1, 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO trips.trip (id, code, route_version_id, origin_branch_id, service_date, planned_departure, planned_arrival, vehicle_id, layout_version_id, service_class, status, disruption_status)
VALUES
  ('60000000-0000-0000-0000-000000000001', 'TRP-1042-CM', '42000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', CURRENT_DATE, now() + interval '2 hours', now() + interval '6 hours', '50000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', 'VIP', 'SCHEDULED', 'ON_TIME'),
  ('60000000-0000-0000-0000-000000000002', 'TRP-2088-CM', '42000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', CURRENT_DATE, now() + interval '3 hours', now() + interval '7 hours', '50000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000001', 'STANDARD', 'BOARDING', 'ON_TIME')
ON CONFLICT (id) DO NOTHING;

INSERT INTO seats.trip_seat (id, trip_id, layout_seat_id, label, service_class, accessible, sellable)
VALUES
  ('61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', '01A', 'VIP', true, true),
  ('61000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', '05B', 'VIP', false, true),
  ('61000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', '05C', 'VIP', false, true)
ON CONFLICT (id) DO NOTHING;

-- 3. Parcels, Employees, Fiscal Period & Open Cash Shift (M16, M29, M32, M33)
INSERT INTO customers.contact_record (id, customer_id, display_name, status)
VALUES
  ('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000010', 'Etienne Mballa (DEMO)', 'ACTIVE'),
  ('70000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000011', 'Grace Foncha (DEMO)', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO parcels.shipment (id, tracking_no, origin_branch_id, destination_branch_id, sender_contact_id, recipient_contact_id, service_level, contents_category, declared_value_minor, charge_minor, currency, status)
VALUES
  ('71000000-0000-0000-0000-000000000001', 'WB-YAO-88412', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'EXPRESS', 'DOCUMENTS', 25000, 3500, 'XAF', 'IN_TRANSIT')
ON CONFLICT (id) DO NOTHING;

INSERT INTO hr.employee (id, employee_no, display_name, branch_id, hire_date, status)
VALUES
  ('80000000-0000-0000-0000-000000000001', 'EMP-0012', 'Samuel Eto''o Ndong (DEMO)', '10000000-0000-0000-0000-000000000001', '2024-03-01', 'ACTIVE'),
  ('80000000-0000-0000-0000-000000000002', 'EMP-0018', 'Amina Bello (DEMO)', '10000000-0000-0000-0000-000000000001', '2025-01-15', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounting.fiscal_period (id, starts_on, ends_on, status)
VALUES ('90000000-0000-0000-0000-000000000001', date_trunc('month', CURRENT_DATE)::date, (date_trunc('month', CURRENT_DATE) + interval '1 month - 1 day')::date, 'OPEN')
ON CONFLICT (id) DO NOTHING;

INSERT INTO cash.cash_drawer (id, branch_id, code, currency, status)
VALUES ('91000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'DRW-YAO-01', 'XAF', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO cash.cash_shift (id, drawer_id, branch_id, cashier_id, opening_minor, opened_at, status)
VALUES ('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 50000, now() - interval '3 hours', 'OPEN')
ON CONFLICT (id) DO NOTHING;

INSERT INTO workshop.work_order (id, vehicle_id, work_type, priority, estimate_minor, status)
VALUES ('93000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000003', 'BRAKE_INSPECTION', 'HIGH', 145000, 'READY_FOR_RELEASE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO support.support_case (id, case_no, branch_id, category, priority, status)
VALUES ('94000000-0000-0000-0000-000000000001', 'CASE-2026-0041', '10000000-0000-0000-0000-000000000001', 'BAGGAGE_CLAIM', 'HIGH', 'OPEN')
ON CONFLICT (id) DO NOTHING;
