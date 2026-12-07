-- V2__domain_schemas_and_constraints.sql
-- All 45 Bounded-Context Domain Schemas, 255 Normalized Entities, GIST Seat Exclusion Constraint & RLS Policies

CREATE SCHEMA IF NOT EXISTS executive;
CREATE SCHEMA IF NOT EXISTS branches;
CREATE SCHEMA IF NOT EXISTS routes;
CREATE SCHEMA IF NOT EXISTS trips;
CREATE SCHEMA IF NOT EXISTS fleet;
CREATE SCHEMA IF NOT EXISTS seats;
CREATE SCHEMA IF NOT EXISTS reservations;
CREATE SCHEMA IF NOT EXISTS ticketing;
CREATE SCHEMA IF NOT EXISTS pricing;
CREATE SCHEMA IF NOT EXISTS boarding;
CREATE SCHEMA IF NOT EXISTS manifests;
CREATE SCHEMA IF NOT EXISTS customers;
CREATE SCHEMA IF NOT EXISTS travel_cards;
CREATE SCHEMA IF NOT EXISTS loyalty;
CREATE SCHEMA IF NOT EXISTS corporate;
CREATE SCHEMA IF NOT EXISTS parcels;
CREATE SCHEMA IF NOT EXISTS cargo;
CREATE SCHEMA IF NOT EXISTS baggage;
CREATE SCHEMA IF NOT EXISTS warehouses;
CREATE SCHEMA IF NOT EXISTS delivery;
CREATE SCHEMA IF NOT EXISTS tracking;
CREATE SCHEMA IF NOT EXISTS dispatch;
CREATE SCHEMA IF NOT EXISTS drivers;
CREATE SCHEMA IF NOT EXISTS fuel;
CREATE SCHEMA IF NOT EXISTS maintenance;
CREATE SCHEMA IF NOT EXISTS workshop;
CREATE SCHEMA IF NOT EXISTS inventory;
CREATE SCHEMA IF NOT EXISTS procurement;
CREATE SCHEMA IF NOT EXISTS hr;
CREATE SCHEMA IF NOT EXISTS attendance;
CREATE SCHEMA IF NOT EXISTS payroll;
CREATE SCHEMA IF NOT EXISTS accounting;
CREATE SCHEMA IF NOT EXISTS cash;
CREATE SCHEMA IF NOT EXISTS treasury;
CREATE SCHEMA IF NOT EXISTS expenses;
CREATE SCHEMA IF NOT EXISTS budgets;
CREATE SCHEMA IF NOT EXISTS assets;
CREATE SCHEMA IF NOT EXISTS insurance;
CREATE SCHEMA IF NOT EXISTS safety;
CREATE SCHEMA IF NOT EXISTS compliance;
CREATE SCHEMA IF NOT EXISTS support;
CREATE SCHEMA IF NOT EXISTS marketing;
CREATE SCHEMA IF NOT EXISTS documents;
CREATE SCHEMA IF NOT EXISTS analytics;
CREATE SCHEMA IF NOT EXISTS administration;

-- Module M01
CREATE TABLE IF NOT EXISTS executive.management_action (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_type TEXT,
  source_id UUID,
  owner_id UUID,
  due_at TIMESTAMPTZ,
  priority TEXT,
  description TEXT,
  status TEXT,
  resolution TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M01
CREATE TABLE IF NOT EXISTS executive.metric_snapshot (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_code TEXT,
  dimension_key TEXT,
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,
  value NUMERIC(18,2),
  as_of TIMESTAMPTZ,
  definition_version TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.company_profile (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  legal_name TEXT,
  trade_name TEXT,
  registration_no TEXT,
  tax_id TEXT,
  base_currency CHAR(3),
  timezone TEXT,
  logo_object_id UUID,
  config_version INTEGER,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.branch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  name TEXT,
  kind TEXT,
  parent_id UUID,
  city TEXT,
  address TEXT,
  location TEXT,
  manager_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.terminal (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  code TEXT,
  name TEXT,
  address TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.counter (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  terminal_id UUID,
  code TEXT,
  kind TEXT,
  device_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.gate (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  terminal_id UUID,
  code TEXT,
  accessible BOOLEAN,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.branch_calendar (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  weekday INTEGER,
  opens_at TIME,
  closes_at TIME,
  exception_date DATE,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.branch_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
  branch_id UUID,
  role_id UUID,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M02
CREATE TABLE IF NOT EXISTS branches.counter_shift_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  counter_id UUID,
  employee_id UUID,
  valid_range TSTZRANGE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.stop (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  name TEXT,
  terminal_id UUID,
  location TEXT,
  pickup_allowed BOOLEAN,
  dropoff_allowed BOOLEAN,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.route (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  name TEXT,
  origin_stop_id UUID,
  destination_stop_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.route_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id UUID,
  valid_from TIMESTAMPTZ,
  shape TEXT,
  distance_m INTEGER,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.route_stop (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_version_id UUID,
  stop_id UUID,
  sequence INTEGER,
  distance_m INTEGER,
  arrival_offset_min INTEGER,
  departure_offset_min INTEGER,
  pickup_allowed BOOLEAN,
  dropoff_allowed BOOLEAN,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.service_calendar (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id UUID,
  weekdays JSONB,
  start_date DATE,
  end_date DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.calendar_exception (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  calendar_id UUID,
  service_date DATE,
  operation TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M03
CREATE TABLE IF NOT EXISTS routes.route_detour (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_version_id UUID,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  reason TEXT,
  alternative_shape TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip_template (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_version_id UUID,
  calendar_id UUID,
  departure_local TIME,
  service_class TEXT,
  default_layout_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  route_version_id UUID,
  origin_branch_id UUID,
  service_date DATE,
  planned_departure TIMESTAMPTZ,
  planned_arrival TIMESTAMPTZ,
  vehicle_id UUID,
  layout_version_id UUID,
  service_class TEXT,
  status TEXT,
  disruption_status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip_stop (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  sequence INTEGER,
  stop_id UUID,
  planned_arrival TIMESTAMPTZ,
  planned_departure TIMESTAMPTZ,
  actual_arrival TIMESTAMPTZ,
  actual_departure TIMESTAMPTZ,
  pickup_allowed BOOLEAN,
  dropoff_allowed BOOLEAN,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  vehicle_id UUID,
  employee_id UUID,
  assignment_role TEXT,
  planned_range TSTZRANGE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip_disruption (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  reason_code TEXT,
  description TEXT,
  proposed_departure TIMESTAMPTZ,
  new_vehicle_id UUID,
  status TEXT,
  approved_by UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip_state_transition (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  from_state TEXT,
  to_state TEXT,
  reason TEXT,
  actor_id UUID,
  occurred_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M04
CREATE TABLE IF NOT EXISTS trips.trip_cost_allocation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  source_type TEXT,
  source_id UUID,
  cost_center_id UUID,
  amount_minor BIGINT,
  currency CHAR(3),
  allocation_version TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M05
CREATE TABLE IF NOT EXISTS fleet.vehicle (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fleet_code TEXT,
  plate TEXT,
  vin TEXT,
  make TEXT,
  model TEXT,
  year INTEGER,
  vehicle_type TEXT,
  home_branch_id UUID,
  ownership TEXT,
  seat_capacity INTEGER,
  payload_kg NUMERIC(18,2),
  cargo_volume_m3 NUMERIC(18,2),
  odometer_km BIGINT,
  status TEXT,
  asset_id UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M05
CREATE TABLE IF NOT EXISTS fleet.vehicle_document (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  document_type TEXT,
  document_no TEXT,
  issuer TEXT,
  issued_on DATE,
  expires_on DATE,
  object_id UUID,
  verification_status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M05
CREATE TABLE IF NOT EXISTS fleet.odometer_reading (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  reading_km BIGINT,
  recorded_at TIMESTAMPTZ,
  source TEXT,
  verified_by UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M05
CREATE TABLE IF NOT EXISTS fleet.vehicle_block (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  reason_code TEXT,
  source_id UUID,
  blocked_from TIMESTAMPTZ,
  blocked_until TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M06
CREATE TABLE IF NOT EXISTS seats.seat_layout (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  vehicle_type TEXT,
  deck_count INTEGER,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M06
CREATE TABLE IF NOT EXISTS seats.layout_seat (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  layout_id UUID,
  label TEXT,
  deck INTEGER,
  row_no INTEGER,
  column_no INTEGER,
  service_class TEXT,
  accessible BOOLEAN,
  sellable BOOLEAN,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M06
CREATE TABLE IF NOT EXISTS seats.trip_seat (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  layout_seat_id UUID,
  label TEXT,
  service_class TEXT,
  accessible BOOLEAN,
  sellable BOOLEAN,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M06
CREATE TABLE IF NOT EXISTS seats.offline_lease (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  branch_id UUID,
  edge_device_id UUID,
  issued_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  policy_version TEXT,
  signature TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M06
CREATE TABLE IF NOT EXISTS seats.edge_lease_sale (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lease_id UUID,
  edge_sequence BIGINT,
  local_ticket_no TEXT,
  trip_seat_id UUID,
  segment INT4RANGE,
  booking_leg_id UUID,
  receipt_ref TEXT,
  payload_digest TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.booking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT,
  customer_id UUID,
  contact_id UUID,
  channel TEXT,
  branch_id UUID,
  quote_id UUID,
  currency CHAR(3),
  total_minor BIGINT,
  status TEXT,
  expires_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.booking_passenger (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID,
  customer_id UUID,
  display_name TEXT,
  passenger_type TEXT,
  accessibility_request TEXT,
  contact_ref UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.booking_leg (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID,
  passenger_id UUID,
  trip_id UUID,
  board_seq INTEGER,
  alight_seq INTEGER,
  trip_seat_id UUID,
  fare_minor BIGINT,
  tax_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.waitlist_entry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  board_seq INTEGER,
  alight_seq INTEGER,
  party_size INTEGER,
  customer_id UUID,
  priority INTEGER,
  offer_expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.booking_change (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID,
  old_leg_id UUID,
  new_leg_id UUID,
  reason TEXT,
  price_delta_minor BIGINT,
  status TEXT,
  policy_version TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.booking_status_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID,
  previous_status TEXT,
  next_status TEXT,
  reason TEXT,
  source_event_id UUID,
  occurred_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M07
CREATE TABLE IF NOT EXISTS reservations.guest_access_grant (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID,
  contact_id UUID,
  token_digest TEXT,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.ticket (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_no TEXT,
  booking_leg_id UUID,
  issued_at TIMESTAMPTZ,
  token_version INTEGER,
  key_id TEXT,
  status TEXT,
  replaces_ticket_id UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.payment_intent (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_type TEXT,
  order_id UUID,
  amount_minor BIGINT,
  currency CHAR(3),
  method TEXT,
  provider TEXT,
  provider_reference TEXT,
  status TEXT,
  idempotency_key TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.payment_transaction (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  intent_id UUID,
  provider TEXT,
  provider_txn_id TEXT,
  kind TEXT,
  amount_minor BIGINT,
  currency CHAR(3),
  occurred_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.payment_allocation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  transaction_id UUID,
  order_type TEXT,
  order_id UUID,
  amount_minor BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.provider_webhook (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider TEXT,
  event_id TEXT,
  payload_digest TEXT,
  signature_verified BOOLEAN,
  received_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.refund (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_transaction_id UUID,
  booking_leg_id UUID,
  amount_minor BIGINT,
  reason TEXT,
  requested_by UUID,
  approved_by UUID,
  provider_reference TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.fiscal_document (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_no TEXT,
  document_type TEXT,
  source_type TEXT,
  source_id UUID,
  branch_id UUID,
  currency CHAR(3),
  total_minor BIGINT,
  tax_minor BIGINT,
  issued_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.payment_exception (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  intent_id UUID,
  exception_type TEXT,
  amount_minor BIGINT,
  currency CHAR(3),
  reason TEXT,
  assigned_to UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.payment_settlement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider TEXT,
  settlement_ref TEXT,
  gross_minor BIGINT,
  fee_minor BIGINT,
  net_minor BIGINT,
  currency CHAR(3),
  settled_on DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.fiscal_document_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID,
  description TEXT,
  quantity NUMERIC(18,2),
  unit_minor BIGINT,
  discount_minor BIGINT,
  tax_minor BIGINT,
  total_minor BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M08
CREATE TABLE IF NOT EXISTS ticketing.refund_attempt (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  refund_id UUID,
  attempt_no INTEGER,
  provider_request_key TEXT,
  provider_result_ref TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M09
CREATE TABLE IF NOT EXISTS pricing.fare_table (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_version_id UUID,
  board_seq INTEGER,
  alight_seq INTEGER,
  service_class TEXT,
  passenger_category TEXT,
  currency CHAR(3),
  base_minor BIGINT,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M09
CREATE TABLE IF NOT EXISTS pricing.pricing_rule (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  rule_type TEXT,
  priority INTEGER,
  conditions JSONB,
  calculation JSONB,
  stackable BOOLEAN,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M09
CREATE TABLE IF NOT EXISTS pricing.tax_profile (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  jurisdiction TEXT,
  rate NUMERIC(18,2),
  inclusive BOOLEAN,
  gl_account_id UUID,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M09
CREATE TABLE IF NOT EXISTS pricing.price_quote (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  quote_no TEXT,
  scope_type TEXT,
  scope_id UUID,
  inputs JSONB,
  breakdown JSONB,
  rule_version TEXT,
  currency CHAR(3),
  total_minor BIGINT,
  expires_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M10
CREATE TABLE IF NOT EXISTS boarding.boarding_gate_session (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  trip_stop_id UUID,
  gate_id UUID,
  authority_device_id UUID,
  opened_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M10
CREATE TABLE IF NOT EXISTS boarding.ticket_scan (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID,
  trip_id UUID,
  trip_stop_id UUID,
  device_id UUID,
  scanner_id UUID,
  scanned_at TIMESTAMPTZ,
  result TEXT,
  reason TEXT,
  idempotency_key TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M10
CREATE TABLE IF NOT EXISTS boarding.boarding_record (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID,
  trip_id UUID,
  board_seq INTEGER,
  alight_seq INTEGER,
  boarded_at TIMESTAMPTZ,
  alighted_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M10
CREATE TABLE IF NOT EXISTS boarding.boarding_exception (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID,
  trip_id UUID,
  reason_code TEXT,
  evidence_object_id UUID,
  requested_by UUID,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M11
CREATE TABLE IF NOT EXISTS manifests.manifest_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  generated_at TIMESTAMPTZ,
  snapshot_hash TEXT,
  signature TEXT,
  object_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M11
CREATE TABLE IF NOT EXISTS manifests.manifest_entry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  manifest_id UUID,
  ticket_id UUID,
  seat_label TEXT,
  passenger_id UUID,
  board_seq INTEGER,
  alight_seq INTEGER,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M11
CREATE TABLE IF NOT EXISTS manifests.manifest_reconciliation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  trip_stop_id UUID,
  expected_count INTEGER,
  actual_count INTEGER,
  variance_reason TEXT,
  signed_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.customer (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT,
  display_name TEXT,
  locale TEXT,
  status TEXT,
  account_user_id UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.customer_contact (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID,
  kind TEXT,
  encrypted_value BYTEA,
  lookup_hmac BYTEA,
  verified_at TIMESTAMPTZ,
  is_primary BOOLEAN,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.consent_record (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID,
  purpose TEXT,
  notice_version TEXT,
  decision TEXT,
  recorded_at TIMESTAMPTZ,
  source TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.privacy_request (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID,
  request_type TEXT,
  verified_at TIMESTAMPTZ,
  due_at TIMESTAMPTZ,
  decision TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.customer_merge (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_customer_id UUID,
  target_customer_id UUID,
  reason TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.contact_record (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID,
  display_name TEXT,
  encrypted_phone BYTEA,
  encrypted_email BYTEA,
  lookup_hmac BYTEA,
  verified_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M12
CREATE TABLE IF NOT EXISTS customers.verification_challenge (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id UUID,
  purpose TEXT,
  secret_hash TEXT,
  expires_at TIMESTAMPTZ,
  attempt_count INTEGER,
  consumed_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M13
CREATE TABLE IF NOT EXISTS travel_cards.travel_card (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  serial TEXT,
  customer_id UUID,
  token_hash TEXT,
  card_type TEXT,
  issued_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M13
CREATE TABLE IF NOT EXISTS travel_cards.pass_product (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  name TEXT,
  route_scope JSONB,
  trip_limit INTEGER,
  validity_days INTEGER,
  price_minor BIGINT,
  policy_version TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M13
CREATE TABLE IF NOT EXISTS travel_cards.pass_entitlement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID,
  customer_id UUID,
  card_id UUID,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  issued_units INTEGER,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M13
CREATE TABLE IF NOT EXISTS travel_cards.pass_redemption (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entitlement_id UUID,
  booking_leg_id UUID,
  units INTEGER,
  operation TEXT,
  source_event_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M14
CREATE TABLE IF NOT EXISTS loyalty.loyalty_program_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  rules JSONB,
  valid_from TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M14
CREATE TABLE IF NOT EXISTS loyalty.loyalty_account (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID,
  program_id UUID,
  tier TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M14
CREATE TABLE IF NOT EXISTS loyalty.points_entry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  operation TEXT,
  points BIGINT,
  source_type TEXT,
  source_id UUID,
  expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M14
CREATE TABLE IF NOT EXISTS loyalty.reward_hold (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  booking_id UUID,
  points BIGINT,
  expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M15
CREATE TABLE IF NOT EXISTS corporate.corporate_account (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  legal_name TEXT,
  tax_id TEXT,
  credit_limit_minor BIGINT,
  terms_days INTEGER,
  billing_contact_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M15
CREATE TABLE IF NOT EXISTS corporate.corporate_contract (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  policy JSONB,
  valid_from DATE,
  valid_to DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M15
CREATE TABLE IF NOT EXISTS corporate.corporate_traveller (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  customer_id UUID,
  "authorization" TEXT,
  valid_until DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M15
CREATE TABLE IF NOT EXISTS corporate.corporate_credit_hold (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  booking_id UUID,
  amount_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M15
CREATE TABLE IF NOT EXISTS corporate.corporate_invoice (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  document_id UUID,
  period_start DATE,
  period_end DATE,
  due_date DATE,
  total_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M16
CREATE TABLE IF NOT EXISTS parcels.shipment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tracking_no TEXT,
  origin_branch_id UUID,
  destination_branch_id UUID,
  sender_contact_id UUID,
  recipient_contact_id UUID,
  service_level TEXT,
  contents_category TEXT,
  declared_value_minor BIGINT,
  charge_minor BIGINT,
  currency CHAR(3),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M16
CREATE TABLE IF NOT EXISTS parcels.shipment_piece (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id UUID,
  barcode TEXT,
  weight_g BIGINT,
  length_mm INTEGER,
  width_mm INTEGER,
  height_mm INTEGER,
  seal_no TEXT,
  condition TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M16
CREATE TABLE IF NOT EXISTS parcels.custody_event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  piece_id UUID,
  from_custodian_id UUID,
  to_custodian_id UUID,
  location_id UUID,
  trip_id UUID,
  event_type TEXT,
  occurred_at TIMESTAMPTZ,
  proof_object_id UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M16
CREATE TABLE IF NOT EXISTS parcels.parcel_claim (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id UUID,
  reason_code TEXT,
  declared_value_minor BIGINT,
  requested_minor BIGINT,
  approved_minor BIGINT,
  policy_version TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M16
CREATE TABLE IF NOT EXISTS parcels.shipment_route_leg (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id UUID,
  sequence INTEGER,
  origin_branch_id UUID,
  destination_branch_id UUID,
  trip_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M16
CREATE TABLE IF NOT EXISTS parcels.shipment_state_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id UUID,
  previous_status TEXT,
  next_status TEXT,
  reason TEXT,
  source_event_id UUID,
  occurred_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M17
CREATE TABLE IF NOT EXISTS cargo.consignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT,
  shipper_id UUID,
  consignee_id UUID,
  origin_branch_id UUID,
  destination_branch_id UUID,
  commodity_code TEXT,
  total_weight_g BIGINT,
  total_volume_cm3 BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M17
CREATE TABLE IF NOT EXISTS cargo.freight_piece (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  consignment_id UUID,
  barcode TEXT,
  weight_g BIGINT,
  volume_cm3 BIGINT,
  handling_code TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M17
CREATE TABLE IF NOT EXISTS cargo.cargo_allocation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  source_type TEXT,
  source_piece_id UUID,
  segment INT4RANGE,
  weight_g BIGINT,
  volume_cm3 BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M17
CREATE TABLE IF NOT EXISTS cargo.load_plan (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  vehicle_id UUID,
  payload_g BIGINT,
  volume_cm3 BIGINT,
  distribution JSONB,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M17
CREATE TABLE IF NOT EXISTS cargo.waybill (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT,
  consignment_id UUID,
  load_plan_id UUID,
  document_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M17
CREATE TABLE IF NOT EXISTS cargo.cargo_capacity_segment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  segment_no INTEGER,
  max_weight_g BIGINT,
  max_volume_cm3 BIGINT,
  allocated_weight_g BIGINT,
  allocated_volume_cm3 BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M18
CREATE TABLE IF NOT EXISTS baggage.baggage_piece (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID,
  tag_no TEXT,
  weight_g BIGINT,
  volume_cm3 BIGINT,
  condition TEXT,
  excess_fee_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M18
CREATE TABLE IF NOT EXISTS baggage.baggage_event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  piece_id UUID,
  trip_stop_id UUID,
  event_type TEXT,
  operator_id UUID,
  occurred_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M18
CREATE TABLE IF NOT EXISTS baggage.lost_property (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  branch_id UUID,
  tag_no TEXT,
  description TEXT,
  object_id UUID,
  custodian_id UUID,
  claimant_ref UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M19
CREATE TABLE IF NOT EXISTS warehouses.warehouse (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  code TEXT,
  name TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M19
CREATE TABLE IF NOT EXISTS warehouses.storage_bin (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  warehouse_id UUID,
  code TEXT,
  zone TEXT,
  capacity_cm3 BIGINT,
  restriction_code TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M19
CREATE TABLE IF NOT EXISTS warehouses.custody_location (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  piece_type TEXT,
  piece_id UUID,
  bin_id UUID,
  custodian_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M19
CREATE TABLE IF NOT EXISTS warehouses.warehouse_transfer (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  piece_type TEXT,
  piece_id UUID,
  from_bin_id UUID,
  to_bin_id UUID,
  receiving_branch_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M19
CREATE TABLE IF NOT EXISTS warehouses.custody_count (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  warehouse_id UUID,
  opened_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M19
CREATE TABLE IF NOT EXISTS warehouses.custody_count_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  count_id UUID,
  piece_type TEXT,
  piece_id UUID,
  expected_bin_id UUID,
  observed_bin_id UUID,
  result TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M20
CREATE TABLE IF NOT EXISTS delivery.delivery_job (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id UUID,
  job_type TEXT,
  address_encrypted BYTEA,
  zone_id UUID,
  window_start TIMESTAMPTZ,
  window_end TIMESTAMPTZ,
  agent_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M20
CREATE TABLE IF NOT EXISTS delivery.delivery_zone (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  geometry TEXT,
  tariff_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M20
CREATE TABLE IF NOT EXISTS delivery.delivery_attempt (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID,
  attempt_no INTEGER,
  occurred_at TIMESTAMPTZ,
  outcome TEXT,
  reason_code TEXT,
  location TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M20
CREATE TABLE IF NOT EXISTS delivery.delivery_proof (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID,
  proof_type TEXT,
  verification_hash TEXT,
  object_id UUID,
  recorded_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M21
CREATE TABLE IF NOT EXISTS tracking.gps_device (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  external_device_id TEXT,
  vehicle_id UUID,
  provider TEXT,
  credential_ref TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M21
CREATE TABLE IF NOT EXISTS tracking.telemetry_position (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  device_id UUID,
  vehicle_id UUID,
  trip_id UUID,
  observed_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  location TEXT,
  speed_kph NUMERIC(18,2),
  accuracy_m NUMERIC(18,2),
  source_event_id TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M21
CREATE TABLE IF NOT EXISTS tracking.geofence (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  geometry TEXT,
  rule JSONB,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M21
CREATE TABLE IF NOT EXISTS tracking.telematics_alert (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  trip_id UUID,
  rule_id UUID,
  severity TEXT,
  occurred_at TIMESTAMPTZ,
  ack_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M22
CREATE TABLE IF NOT EXISTS dispatch.bay_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  gate_id UUID,
  planned_range TSTZRANGE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M22
CREATE TABLE IF NOT EXISTS dispatch.dispatch_checklist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  template_version TEXT,
  checked_at TIMESTAMPTZ,
  checked_by UUID,
  results JSONB,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M22
CREATE TABLE IF NOT EXISTS dispatch.dispatch_release (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  checklist_id UUID,
  manifest_id UUID,
  load_plan_id UUID,
  approved_by UUID,
  released_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M23
CREATE TABLE IF NOT EXISTS drivers.crew_profile (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  crew_type TEXT,
  home_branch_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M23
CREATE TABLE IF NOT EXISTS drivers.crew_qualification (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  qualification_type TEXT,
  category TEXT,
  issuer TEXT,
  expires_on DATE,
  verified_at TIMESTAMPTZ,
  object_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M23
CREATE TABLE IF NOT EXISTS drivers.duty_record (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  trip_id UUID,
  duty_range TSTZRANGE,
  source TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M23
CREATE TABLE IF NOT EXISTS drivers.crew_restriction (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  reason_code TEXT,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M24
CREATE TABLE IF NOT EXISTS fuel.fuel_authorization (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  trip_id UUID,
  driver_id UUID,
  litres_ml BIGINT,
  limit_minor BIGINT,
  approved_by UUID,
  expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M24
CREATE TABLE IF NOT EXISTS fuel.fuel_transaction (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  trip_id UUID,
  authorization_id UUID,
  volume_ml BIGINT,
  unit_price NUMERIC(18,2),
  total_minor BIGINT,
  odometer_km BIGINT,
  receipt_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M24
CREATE TABLE IF NOT EXISTS fuel.fuel_tank (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  code TEXT,
  capacity_ml BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M24
CREATE TABLE IF NOT EXISTS fuel.fuel_card (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  serial_hash TEXT,
  vehicle_id UUID,
  employee_id UUID,
  provider_ref TEXT,
  limit_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M24
CREATE TABLE IF NOT EXISTS fuel.fuel_reconciliation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  period_start DATE,
  period_end DATE,
  distance_km BIGINT,
  volume_ml BIGINT,
  variance NUMERIC(18,2),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M24
CREATE TABLE IF NOT EXISTS fuel.tank_movement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tank_id UUID,
  source_type TEXT,
  source_id UUID,
  volume_delta_ml BIGINT,
  measured_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M25
CREATE TABLE IF NOT EXISTS maintenance.maintenance_plan (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_type TEXT,
  task_code TEXT,
  interval_days INTEGER,
  interval_km BIGINT,
  interval_hours INTEGER,
  criticality TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M25
CREATE TABLE IF NOT EXISTS maintenance.maintenance_due (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  plan_id UUID,
  due_date DATE,
  due_odometer_km BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M25
CREATE TABLE IF NOT EXISTS maintenance.vehicle_fault (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  trip_id UUID,
  reported_by UUID,
  severity TEXT,
  description TEXT,
  object_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M25
CREATE TABLE IF NOT EXISTS maintenance.maintenance_release (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  work_order_id UUID,
  inspected_by UUID,
  results JSONB,
  released_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M26
CREATE TABLE IF NOT EXISTS workshop.work_order (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id UUID,
  fault_id UUID,
  work_type TEXT,
  priority TEXT,
  assigned_to UUID,
  estimate_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M26
CREATE TABLE IF NOT EXISTS workshop.work_order_task (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  work_order_id UUID,
  task_code TEXT,
  description TEXT,
  required BOOLEAN,
  completed_at TIMESTAMPTZ,
  result TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M26
CREATE TABLE IF NOT EXISTS workshop.work_order_labor (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  work_order_id UUID,
  employee_id UUID,
  minutes INTEGER,
  rate_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M26
CREATE TABLE IF NOT EXISTS workshop.work_order_part (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  work_order_id UUID,
  stock_movement_id UUID,
  item_id UUID,
  quantity NUMERIC(18,2),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M26
CREATE TABLE IF NOT EXISTS workshop.external_repair (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  work_order_id UUID,
  supplier_id UUID,
  purchase_order_id UUID,
  warranty_ref TEXT,
  accepted_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_item (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sku TEXT,
  name TEXT,
  category TEXT,
  uom TEXT,
  tracking_mode TEXT,
  reorder_level NUMERIC(18,2),
  valuation_method TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_balance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  item_id UUID,
  store_id UUID,
  lot_key TEXT,
  quantity NUMERIC(18,2),
  reserved NUMERIC(18,2),
  average_cost NUMERIC(18,2),
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_movement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  item_id UUID,
  store_id UUID,
  lot_key TEXT,
  movement_type TEXT,
  quantity NUMERIC(18,2),
  unit_cost NUMERIC(18,2),
  source_type TEXT,
  source_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.tyre_asset (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  serial TEXT,
  item_id UUID,
  vehicle_id UUID,
  wheel_position TEXT,
  installed_odometer_km BIGINT,
  tread_mm NUMERIC(18,2),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_count (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id UUID,
  opened_at TIMESTAMPTZ,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_count_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  count_id UUID,
  item_id UUID,
  lot_key TEXT,
  expected_qty NUMERIC(18,2),
  counted_qty NUMERIC(18,2),
  variance_qty NUMERIC(18,2),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_store (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  code TEXT,
  name TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_transfer (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_store_id UUID,
  to_store_id UUID,
  requested_by UUID,
  received_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M27
CREATE TABLE IF NOT EXISTS inventory.stock_transfer_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  transfer_id UUID,
  item_id UUID,
  lot_key TEXT,
  quantity NUMERIC(18,2),
  unit_cost NUMERIC(18,2),
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.supplier (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  legal_name TEXT,
  tax_id TEXT,
  contact_id UUID,
  bank_ref TEXT,
  verification_status TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.purchase_requisition (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  cost_center_id UUID,
  requester_id UUID,
  justification TEXT,
  estimated_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.requisition_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  requisition_id UUID,
  item_id UUID,
  description TEXT,
  quantity NUMERIC(18,2),
  estimated_unit_cost NUMERIC(18,2),
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.supplier_quote (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  requisition_id UUID,
  supplier_id UUID,
  total_minor BIGINT,
  valid_to DATE,
  object_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.purchase_order (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  po_no TEXT,
  supplier_id UUID,
  requisition_id UUID,
  currency CHAR(3),
  total_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.purchase_order_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  po_id UUID,
  item_id UUID,
  description TEXT,
  ordered_qty NUMERIC(18,2),
  unit_cost NUMERIC(18,2),
  tax_minor BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.goods_receipt (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  po_id UUID,
  received_by UUID,
  received_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.goods_receipt_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  receipt_id UUID,
  po_line_id UUID,
  accepted_qty NUMERIC(18,2),
  rejected_qty NUMERIC(18,2),
  condition TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M28
CREATE TABLE IF NOT EXISTS procurement.supplier_invoice_match (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  supplier_id UUID,
  invoice_no TEXT,
  po_id UUID,
  invoice_minor BIGINT,
  variance_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.employee (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_no TEXT,
  user_id UUID,
  display_name TEXT,
  branch_id UUID,
  department_id UUID,
  position_id UUID,
  hire_date DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.employment_contract (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  contract_type TEXT,
  start_date DATE,
  end_date DATE,
  compensation_ref UUID,
  object_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.department (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  name TEXT,
  parent_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.position (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  department_id UUID,
  title TEXT,
  manager_position_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.leave_request (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  leave_type TEXT,
  start_date DATE,
  end_date DATE,
  units NUMERIC(18,2),
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.leave_entry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  leave_type TEXT,
  units NUMERIC(18,2),
  source_id UUID,
  operation TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.hr_case (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  case_type TEXT,
  restricted_notes BYTEA,
  object_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M29
CREATE TABLE IF NOT EXISTS hr.employee_checklist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  kind TEXT,
  items JSONB,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M30
CREATE TABLE IF NOT EXISTS attendance.shift_template (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  start_local TIME,
  end_local TIME,
  break_minutes INTEGER,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M30
CREATE TABLE IF NOT EXISTS attendance.shift_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  branch_id UUID,
  shift_range TSTZRANGE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M30
CREATE TABLE IF NOT EXISTS attendance.attendance_event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  device_id UUID,
  event_type TEXT,
  occurred_at TIMESTAMPTZ,
  source TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M30
CREATE TABLE IF NOT EXISTS attendance.timesheet (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  period_start DATE,
  period_end DATE,
  regular_minutes INTEGER,
  overtime_minutes INTEGER,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M30
CREATE TABLE IF NOT EXISTS attendance.attendance_correction (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  event_id UUID,
  reason TEXT,
  proposed_at TIMESTAMPTZ,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M31
CREATE TABLE IF NOT EXISTS payroll.pay_profile (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  valid_from DATE,
  base_minor BIGINT,
  frequency TEXT,
  ruleset_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M31
CREATE TABLE IF NOT EXISTS payroll.pay_rule_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  effective_from DATE,
  formula JSONB,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M31
CREATE TABLE IF NOT EXISTS payroll.payroll_run (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  period_start DATE,
  period_end DATE,
  branch_id UUID,
  ruleset_id UUID,
  total_gross_minor BIGINT,
  total_net_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M31
CREATE TABLE IF NOT EXISTS payroll.payroll_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  run_id UUID,
  employee_id UUID,
  component_code TEXT,
  amount_minor BIGINT,
  kind TEXT,
  source_ref TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M31
CREATE TABLE IF NOT EXISTS payroll.payslip (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  run_id UUID,
  employee_id UUID,
  object_id UUID,
  net_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.gl_account (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT UNIQUE,
  name TEXT,
  account_type TEXT,
  parent_id UUID,
  control_account BOOLEAN,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.fiscal_period (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  starts_on DATE,
  ends_on DATE,
  status TEXT,
  closed_by UUID,
  closed_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.cost_center (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  branch_id UUID,
  name TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.posting_rule (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_event_type TEXT,
  account_mapping JSONB,
  valid_from DATE,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.journal_entry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  journal_no TEXT,
  source_event_id UUID,
  period_id UUID,
  posting_date DATE,
  branch_id UUID,
  currency CHAR(3),
  reversal_of UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.journal_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  journal_id UUID,
  account_id UUID,
  branch_id UUID,
  cost_center_id UUID,
  trip_id UUID,
  debit_minor BIGINT,
  credit_minor BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.subledger_item (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  party_type TEXT,
  party_id UUID,
  document_id UUID,
  control_account_id UUID,
  original_minor BIGINT,
  due_date DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.subledger_allocation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  item_id UUID,
  source_journal_id UUID,
  amount_minor BIGINT,
  operation TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.accounting_posting_attempt (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_event_id UUID,
  rule_version TEXT,
  reason TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M32
CREATE TABLE IF NOT EXISTS accounting.financial_opening_batch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  period_id UUID,
  source_digest TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M33
CREATE TABLE IF NOT EXISTS cash.cash_drawer (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  counter_id UUID,
  code TEXT,
  currency CHAR(3),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M33
CREATE TABLE IF NOT EXISTS cash.cash_shift (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  drawer_id UUID,
  cashier_id UUID,
  opening_minor BIGINT,
  opened_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M33
CREATE TABLE IF NOT EXISTS cash.cash_movement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shift_id UUID,
  source_type TEXT,
  source_id UUID,
  movement_type TEXT,
  amount_minor BIGINT,
  currency CHAR(3),
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M33
CREATE TABLE IF NOT EXISTS cash.cash_count (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shift_id UUID,
  denominations JSONB,
  counted_minor BIGINT,
  expected_minor BIGINT,
  variance_minor BIGINT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M33
CREATE TABLE IF NOT EXISTS cash.cash_remittance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id UUID,
  amount_minor BIGINT,
  currency CHAR(3),
  bag_reference TEXT,
  recipient_id UUID,
  deposit_ref TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M34
CREATE TABLE IF NOT EXISTS treasury.treasury_account (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  institution TEXT,
  masked_ref TEXT,
  currency CHAR(3),
  gl_account_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M34
CREATE TABLE IF NOT EXISTS treasury.payment_batch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_no TEXT,
  source_type TEXT,
  currency CHAR(3),
  total_minor BIGINT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M34
CREATE TABLE IF NOT EXISTS treasury.payment_batch_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID,
  subledger_item_id UUID,
  beneficiary_ref TEXT,
  amount_minor BIGINT,
  external_ref TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M34
CREATE TABLE IF NOT EXISTS treasury.statement_import (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID,
  file_digest TEXT,
  period_start DATE,
  period_end DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M34
CREATE TABLE IF NOT EXISTS treasury.bank_statement_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  import_id UUID,
  external_ref TEXT,
  booking_date DATE,
  signed_minor BIGINT,
  description TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M34
CREATE TABLE IF NOT EXISTS treasury.reconciliation_match (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  statement_line_id UUID,
  source_type TEXT,
  source_id UUID,
  amount_minor BIGINT,
  confirmed_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M35
CREATE TABLE IF NOT EXISTS expenses.expense_claim (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  branch_id UUID,
  trip_id UUID,
  cost_center_id UUID,
  currency CHAR(3),
  total_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M35
CREATE TABLE IF NOT EXISTS expenses.expense_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  claim_id UUID,
  category TEXT,
  expense_date DATE,
  amount_minor BIGINT,
  tax_minor BIGINT,
  receipt_object_id UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M35
CREATE TABLE IF NOT EXISTS expenses.cash_advance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  employee_id UUID,
  trip_id UUID,
  issued_minor BIGINT,
  due_date DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M35
CREATE TABLE IF NOT EXISTS expenses.advance_settlement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  advance_id UUID,
  claim_id UUID,
  returned_minor BIGINT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M36
CREATE TABLE IF NOT EXISTS budgets.budget_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  fiscal_year INTEGER,
  scenario TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M36
CREATE TABLE IF NOT EXISTS budgets.budget_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  budget_id UUID,
  period_id UUID,
  branch_id UUID,
  cost_center_id UUID,
  account_id UUID,
  amount_minor BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M36
CREATE TABLE IF NOT EXISTS budgets.budget_commitment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  budget_line_id UUID,
  source_type TEXT,
  source_id UUID,
  amount_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M36
CREATE TABLE IF NOT EXISTS budgets.budget_revision (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  budget_id UUID,
  reason TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M37
CREATE TABLE IF NOT EXISTS assets.fixed_asset (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tag TEXT,
  asset_class TEXT,
  branch_id UUID,
  custodian_id UUID,
  acquired_on DATE,
  cost_minor BIGINT,
  residual_minor BIGINT,
  useful_life_months INTEGER,
  method TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M37
CREATE TABLE IF NOT EXISTS assets.asset_movement (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id UUID,
  from_branch_id UUID,
  to_branch_id UUID,
  approved_by UUID,
  effective_date DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M37
CREATE TABLE IF NOT EXISTS assets.depreciation_run (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  period_id UUID,
  method_version TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M37
CREATE TABLE IF NOT EXISTS assets.depreciation_line (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  run_id UUID,
  asset_id UUID,
  amount_minor BIGINT,
  carrying_minor BIGINT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M37
CREATE TABLE IF NOT EXISTS assets.asset_disposal (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id UUID,
  disposal_date DATE,
  proceeds_minor BIGINT,
  reason TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M38
CREATE TABLE IF NOT EXISTS insurance.insurance_policy (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  policy_no TEXT,
  insurer TEXT,
  coverage_type TEXT,
  valid_from DATE,
  valid_to DATE,
  premium_minor BIGINT,
  coverage_limit_minor BIGINT,
  deductible_minor BIGINT,
  verification_status TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M38
CREATE TABLE IF NOT EXISTS insurance.insurance_coverage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  policy_id UUID,
  subject_type TEXT,
  subject_id UUID,
  coverage_code TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M38
CREATE TABLE IF NOT EXISTS insurance.insurance_claim (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  policy_id UUID,
  source_type TEXT,
  source_id UUID,
  claim_minor BIGINT,
  insurer_reference TEXT,
  settled_minor BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M39
CREATE TABLE IF NOT EXISTS safety.safety_incident (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID,
  vehicle_id UUID,
  incident_type TEXT,
  severity TEXT,
  occurred_at TIMESTAMPTZ,
  location TEXT,
  restricted_summary BYTEA,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M39
CREATE TABLE IF NOT EXISTS safety.incident_action (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  incident_id UUID,
  action_type TEXT,
  actor_id UUID,
  occurred_at TIMESTAMPTZ,
  restricted_notes BYTEA,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M39
CREATE TABLE IF NOT EXISTS safety.safety_inspection (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_type TEXT,
  subject_id UUID,
  template_version TEXT,
  inspected_by UUID,
  findings JSONB,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M39
CREATE TABLE IF NOT EXISTS safety.corrective_action (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_type TEXT,
  source_id UUID,
  owner_id UUID,
  due_at TIMESTAMPTZ,
  severity TEXT,
  verification TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M40
CREATE TABLE IF NOT EXISTS compliance.compliance_obligation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  jurisdiction TEXT,
  authority TEXT,
  source_uri TEXT,
  applicability TEXT,
  owner_id UUID,
  mandatory BOOLEAN,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M40
CREATE TABLE IF NOT EXISTS compliance.permit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_type TEXT,
  subject_id UUID,
  permit_type TEXT,
  issuer TEXT,
  reference TEXT,
  valid_from DATE,
  valid_to DATE,
  object_id UUID,
  verified_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M40
CREATE TABLE IF NOT EXISTS compliance.policy_pack (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kind TEXT,
  source_ref TEXT,
  configuration JSONB,
  effective_from TIMESTAMPTZ,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M40
CREATE TABLE IF NOT EXISTS compliance.filing (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  obligation_id UUID,
  period_start DATE,
  period_end DATE,
  due_on DATE,
  artifact_id UUID,
  submission_proof_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M40
CREATE TABLE IF NOT EXISTS compliance.policy_approval (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  policy_pack_id UUID,
  reviewer_id UUID,
  review_role TEXT,
  decision TEXT,
  decided_at TIMESTAMPTZ,
  fixture_digest TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M40
CREATE TABLE IF NOT EXISTS compliance.retention_policy (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  classification TEXT,
  purpose TEXT,
  rule_version TEXT,
  retention_expression TEXT,
  legal_basis TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M41
CREATE TABLE IF NOT EXISTS support.support_case (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_no TEXT,
  customer_id UUID,
  branch_id UUID,
  source_type TEXT,
  source_id UUID,
  category TEXT,
  priority TEXT,
  assignee_id UUID,
  due_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M41
CREATE TABLE IF NOT EXISTS support.case_message (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id UUID,
  author_id UUID,
  visibility TEXT,
  body_encrypted BYTEA,
  object_id UUID,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M41
CREATE TABLE IF NOT EXISTS support.case_resolution (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id UUID,
  outcome TEXT,
  action_ref UUID,
  reason TEXT,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M41
CREATE TABLE IF NOT EXISTS support.knowledge_article (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug TEXT,
  locale TEXT,
  title TEXT,
  body TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M42
CREATE TABLE IF NOT EXISTS marketing.campaign (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT,
  audience_rule JSONB,
  channel TEXT,
  template_id UUID,
  scheduled_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M42
CREATE TABLE IF NOT EXISTS marketing.voucher (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code_hash TEXT,
  pricing_rule_id UUID,
  max_uses INTEGER,
  max_per_customer INTEGER,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M42
CREATE TABLE IF NOT EXISTS marketing.voucher_redemption (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  voucher_id UUID,
  customer_id UUID,
  booking_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M42
CREATE TABLE IF NOT EXISTS marketing.message_template (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_key TEXT,
  locale TEXT,
  classification TEXT,
  body TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M42
CREATE TABLE IF NOT EXISTS marketing.campaign_delivery (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID,
  customer_id UUID,
  notification_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M43
CREATE TABLE IF NOT EXISTS documents.document_object (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  object_key TEXT,
  sha256 TEXT,
  media_type TEXT,
  size_bytes BIGINT,
  scan_status TEXT,
  classification TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M43
CREATE TABLE IF NOT EXISTS documents.document_record (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_type TEXT,
  subject_id UUID,
  branch_id UUID,
  owner_id UUID,
  document_type TEXT,
  retention_policy_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M43
CREATE TABLE IF NOT EXISTS documents.document_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  record_id UUID,
  object_id UUID,
  created_by UUID,
  expires_on DATE,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M43
CREATE TABLE IF NOT EXISTS documents.legal_hold (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  record_id UUID,
  reason TEXT,
  placed_by UUID,
  released_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M43
CREATE TABLE IF NOT EXISTS documents.document_access_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  record_id UUID,
  actor_id UUID,
  action TEXT,
  occurred_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M44
CREATE TABLE IF NOT EXISTS analytics.report_definition (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  name TEXT,
  query_ref TEXT,
  allowed_scope JSONB,
  definition JSONB,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M44
CREATE TABLE IF NOT EXISTS analytics.report_job (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID,
  requester_id UUID,
  filters JSONB,
  as_of TIMESTAMPTZ,
  object_id UUID,
  row_count BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M44
CREATE TABLE IF NOT EXISTS analytics.report_schedule (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID,
  owner_id UUID,
  cron_expr TEXT,
  authorized_recipient_ref UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M44
CREATE TABLE IF NOT EXISTS analytics.data_quality_issue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_type TEXT,
  source_id UUID,
  rule_code TEXT,
  detected_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.app_user (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  oidc_subject TEXT,
  employee_id UUID,
  customer_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.role_definition (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT,
  scope_type TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.permission_definition (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT,
  description TEXT,
  risk_level TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.role_permission (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role_id UUID,
  permission_id UUID,
  conditions JSONB,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.access_grant (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
  role_id UUID,
  branch_id UUID,
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.device_registration (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  device_id TEXT,
  branch_id UUID,
  device_kind TEXT,
  key_fingerprint TEXT,
  certificate_expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.integration_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  adapter_type TEXT,
  provider TEXT,
  endpoint TEXT,
  secret_ref TEXT,
  environment TEXT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.notification (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source_event_id UUID,
  recipient_ref UUID,
  template_id UUID,
  channel TEXT,
  status TEXT,
  attempts INTEGER,
  next_attempt_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.outbox_event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID,
  aggregate_type TEXT,
  aggregate_id UUID,
  event_type TEXT,
  schema_version INTEGER,
  payload JSONB,
  occurred_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.inbox_event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  consumer TEXT,
  event_id UUID,
  payload_digest TEXT,
  processed_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.idempotency_record (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  principal_scope TEXT,
  operation TEXT,
  key TEXT,
  request_hash TEXT,
  response_ref TEXT,
  expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.audit_event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id UUID,
  branch_id UUID,
  action TEXT,
  resource_type TEXT,
  resource_id UUID,
  occurred_at TIMESTAMPTZ,
  correlation_id UUID,
  outcome TEXT,
  before_digest TEXT,
  after_digest TEXT,
  previous_hash TEXT,
  event_hash TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.sync_envelope (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  device_id UUID,
  local_sequence BIGINT,
  event_id UUID,
  payload_digest TEXT,
  signature TEXT,
  received_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.approval_request (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  resource_type TEXT,
  resource_id UUID,
  command_key TEXT,
  maker_id UUID,
  request_digest TEXT,
  amount_minor BIGINT,
  currency CHAR(3),
  expires_at TIMESTAMPTZ,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.approval_decision (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID,
  reviewer_id UUID,
  decision TEXT,
  reason TEXT,
  decided_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.sync_conflict (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  device_id UUID,
  envelope_id UUID,
  conflict_code TEXT,
  evidence_ref UUID,
  resolution_ref UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.notification_attempt (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  notification_id UUID,
  attempt_no INTEGER,
  provider_ref TEXT,
  outcome TEXT,
  attempted_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.configuration_version (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  config_key TEXT,
  value JSONB,
  effective_from TIMESTAMPTZ,
  approved_by UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.number_sequence (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sequence_key TEXT,
  branch_id UUID,
  period_key TEXT,
  next_value BIGINT,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Module M45
CREATE TABLE IF NOT EXISTS administration.resource_ref (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  resource_type TEXT,
  resource_id UUID,
  owning_module TEXT,
  branch_id UUID,
  status TEXT,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

-- Authoritative Concurrency-Critical Seat Claim Constraint (SRS-001)
ALTER TABLE IF EXISTS seats.trip_seat ADD COLUMN IF NOT EXISTS trip_id UUID;
ALTER TABLE IF EXISTS seats.trip_seat ADD CONSTRAINT trip_seat_trip_id_uq UNIQUE (trip_id, id);

CREATE TABLE IF NOT EXISTS seats.seat_claim (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL,
  trip_seat_id UUID NOT NULL,
  segment INT4RANGE NOT NULL,
  claim_type TEXT NOT NULL CHECK (claim_type IN ('BOOKING','OFFLINE_LEASE','BLOCK')),
  state TEXT NOT NULL CHECK (state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED','LEASED','BLOCKED','EXPIRED','RELEASED')),
  booking_leg_id UUID,
  lease_id UUID,
  expires_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  CONSTRAINT seat_claim_trip_seat_fk FOREIGN KEY (trip_id, trip_seat_id) REFERENCES seats.trip_seat(trip_id, id),
  CONSTRAINT seat_claim_valid_segment CHECK (NOT isempty(segment) AND NOT lower_inf(segment) AND NOT upper_inf(segment) AND lower(segment) >= 0 AND lower_inc(segment) AND NOT upper_inc(segment)),
  CONSTRAINT seat_claim_hold_expiry CHECK (state NOT IN ('HELD','PAYMENT_PENDING') OR expires_at IS NOT NULL),
  CONSTRAINT seat_claim_source CHECK (
    (claim_type = 'BOOKING' AND booking_leg_id IS NOT NULL AND lease_id IS NULL)
    OR (claim_type = 'OFFLINE_LEASE' AND lease_id IS NOT NULL AND booking_leg_id IS NULL)
    OR (claim_type = 'BLOCK' AND booking_leg_id IS NULL AND lease_id IS NULL)
  ),
  CONSTRAINT seat_claim_nonoverlap EXCLUDE USING gist (trip_id WITH =, trip_seat_id WITH =, segment WITH &&)
    WHERE (state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED','LEASED','BLOCKED'))
);

CREATE UNIQUE INDEX IF NOT EXISTS seat_claim_active_leg_uq ON seats.seat_claim(booking_leg_id)
  WHERE booking_leg_id IS NOT NULL AND state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED');
CREATE INDEX IF NOT EXISTS seat_claim_expiry_idx ON seats.seat_claim(expires_at)
  WHERE state IN ('HELD','PAYMENT_PENDING');

-- Defense-in-Depth PostgreSQL Row-Level Security (RLS) on Branch-Scoped Tables
ALTER TABLE IF EXISTS cash.cash_shift ADD COLUMN IF NOT EXISTS branch_id UUID;
ALTER TABLE cash.cash_shift ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash.cash_shift FORCE ROW LEVEL SECURITY;
CREATE POLICY cash_shift_branch_isolation ON cash.cash_shift
  USING (
    current_setting('app.acting_role', true) IN ('FINANCE_MANAGER','AUDITOR','HQ_EXEC')
    OR branch_id::text = current_setting('app.branch_id', true)
  );
