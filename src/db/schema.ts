import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  uuid,
  numeric,
  uniqueIndex,
  index,
  pgSequence,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ==========================================
// PostgreSQL Monotonic Sequences (Never Reused)
// ==========================================
export const tripSerialSeq = pgSequence("trip_serial_seq", {
  startWith: 1,
  increment: 1,
});

export const loadTokenSerialSeq = pgSequence("load_token_serial_seq", {
  startWith: 1,
  increment: 1,
});

export const outTokenSerialSeq = pgSequence("out_token_serial_seq", {
  startWith: 1,
  increment: 1,
});

export const ownerCodeSeq = pgSequence("owner_code_seq", {
  startWith: 1,
  increment: 1,
});

export const driverCodeSeq = pgSequence("driver_code_seq", {
  startWith: 1,
  increment: 1,
});

// ==========================================
// Better Auth Core Tables
// ==========================================
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("staff"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ==========================================
// KMR LOGISTICS Domain Tables
// ==========================================
export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerCode: text("owner_code"),
    name: text("name").notNull(),
    ownerName: text("owner_name"),
    normalizedName: text("normalized_name").notNull(),
    contactPhone: text("contact_phone"),
    alternatePhone: text("alternate_phone"),
    companyType: text("company_type").notNull().default("COMPANY"),
    gstNumber: text("gst_number"),
    address: text("address"),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("customers_normalized_name_idx").on(table.normalizedName),
    uniqueIndex("customers_owner_code_idx").on(table.ownerCode),
    index("customers_name_idx").on(table.name),
    index("customers_active_idx").on(table.isActive),
  ]
);

export const drivers = pgTable(
  "drivers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    driverCode: text("driver_code").notNull(),
    name: text("name").notNull(),
    mobile: text("mobile").notNull(),
    licenseNumber: text("license_number"),
    assignedVehicleId: uuid("assigned_vehicle_id").references(
      (): AnyPgColumn => vehicles.id,
      { onDelete: "set null" }
    ),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("drivers_code_idx").on(table.driverCode),
    index("drivers_name_idx").on(table.name),
    index("drivers_mobile_idx").on(table.mobile),
    index("drivers_vehicle_idx").on(table.assignedVehicleId),
  ]
);

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    stateCode: text("state_code").notNull(),
    rtoCode: text("rto_code").notNull(),
    seriesCode: text("series_code").notNull().default(""),
    lastFour: text("last_four").notNull(),
    vehicleNumberFormatted: text("vehicle_number_formatted").notNull(),
    vehicleNumberNormalized: text("vehicle_number_normalized").notNull(),
    vehicleType: text("vehicle_type").notNull().default("Lorry"),
    capacityTons: text("capacity_tons"),
    notes: text("notes"),
    currentDriverId: uuid("current_driver_id").references(
      (): AnyPgColumn => drivers.id,
      { onDelete: "set null" }
    ),
    driverName: text("driver_name").notNull(),
    contactDetails: text("contact_details").notNull(),
    belongsTo: text("belongs_to").notNull(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
    totalTrips: integer("total_trips").notNull().default(0),
    lastVisitAt: timestamp("last_visit_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("vehicles_normalized_idx").on(table.vehicleNumberNormalized),
    index("vehicles_last_four_idx").on(table.lastFour),
    index("vehicles_customer_idx").on(table.customerId),
    index("vehicles_driver_idx").on(table.currentDriverId),
  ]
);

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    serialNumber: integer("serial_number").notNull(),
    serialDisplay: text("serial_display").notNull(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    driverId: uuid("driver_id").references(() => drivers.id, { onDelete: "set null" }),
    tripNumber: integer("trip_number").notNull(),
    tripDate: text("trip_date"),
    vehicleNumberFormatted: text("vehicle_number_formatted").notNull(),
    vehicleType: text("vehicle_type"),
    driverCodeSnapshot: text("driver_code_snapshot"),
    driverName: text("driver_name").notNull(),
    contactDetails: text("contact_details").notNull(),
    ownerCodeSnapshot: text("owner_code_snapshot"),
    belongsTo: text("belongs_to").notNull(),
    ownerName: text("owner_name"),
    ownerMobile: text("owner_mobile"),
    startingLocation: text("starting_location"),
    destination: text("destination"),
    cargoDetails: text("cargo_details"),
    remarks: text("remarks"),
    paymentType: text("payment_type").notNull(), // 'CASH' | 'CREDIT'
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    status: text("status").notNull().default("ENTERED"), // 'ENTERED' | 'LOADED' | 'EXITED'
    idempotencyKey: text("idempotency_key"),
    createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
    entryAt: timestamp("entry_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("trips_serial_number_idx").on(table.serialNumber),
    uniqueIndex("trips_serial_display_idx").on(table.serialDisplay),
    uniqueIndex("trips_vehicle_trip_number_idx").on(table.vehicleId, table.tripNumber),
    uniqueIndex("trips_idempotency_key_idx").on(table.idempotencyKey),
    index("trips_entry_at_idx").on(table.entryAt),
    index("trips_trip_date_idx").on(table.tripDate),
    index("trips_customer_idx").on(table.customerId),
    index("trips_driver_idx").on(table.driverId),
    index("trips_payment_type_idx").on(table.paymentType),
  ]
);

export const tokens = pgTable(
  "tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    tokenType: text("token_type").notNull(), // 'LOAD' | 'OUT'
    serialNumber: integer("serial_number").notNull(),
    tokenNumber: text("token_number").notNull(), // 'LT-0001' | 'OT-0001'
    vehicleNumberFormatted: text("vehicle_number_formatted").notNull(),
    paymentType: text("payment_type").notNull(), // 'CASH' | 'CREDIT'
    printCount: integer("print_count").notNull().default(1),
    lastPrintedAt: timestamp("last_printed_at", { withTimezone: true }),
    issuedByUserId: text("issued_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("tokens_token_number_idx").on(table.tokenNumber),
    uniqueIndex("tokens_trip_type_idx").on(table.tripId, table.tokenType),
    index("tokens_type_created_idx").on(table.tokenType, table.createdAt),
    index("tokens_vehicle_idx").on(table.vehicleId),
  ]
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    paymentType: text("payment_type").notNull(), // 'CASH' | 'CREDIT'
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    status: text("status").notNull().default("PENDING"), // 'PAID' | 'PENDING' | 'PARTIAL'
    paidAt: timestamp("paid_at", { withTimezone: true }),
    referenceNo: text("reference_no"),
    notes: text("notes"),
    recordedByUserId: text("recorded_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("payments_trip_id_idx").on(table.tripId),
    index("payments_type_status_idx").on(table.paymentType, table.status),
    index("payments_vehicle_idx").on(table.vehicleId),
    index("payments_customer_idx").on(table.customerId),
    index("payments_created_at_idx").on(table.createdAt),
  ]
);

export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey().default(1),
  companyName: text("company_name").notNull().default("KMR LOGISTICS"),
  location: text("location").notNull().default("UTHUKOTTAI"),
  defaultStatePrefix: text("default_state_prefix").notNull().default("TN"),
  defaultCashAmount: numeric("default_cash_amount", { precision: 12, scale: 2 })
    .notNull()
    .default("0.00"),
  defaultCreditAmount: numeric("default_credit_amount", { precision: 12, scale: 2 })
    .notNull()
    .default("0.00"),
  tokenFooterText: text("token_footer_text")
    .notNull()
    .default("Authorized Gate Pass • KMR LOGISTICS, Uthukottai"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const registrationStates = pgTable(
  "registration_states",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("registration_states_code_idx").on(table.code),
    index("registration_states_active_idx").on(table.isActive, table.sortOrder),
  ]
);

// ==========================================
// Relations
// ==========================================
export const customersRelations = relations(customers, ({ many }) => ({
  vehicles: many(vehicles),
  trips: many(trips),
  payments: many(payments),
}));

export const driversRelations = relations(drivers, ({ one, many }) => ({
  assignedVehicle: one(vehicles, {
    fields: [drivers.assignedVehicleId],
    references: [vehicles.id],
  }),
  trips: many(trips),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  customer: one(customers, {
    fields: [vehicles.customerId],
    references: [customers.id],
  }),
  currentDriver: one(drivers, {
    fields: [vehicles.currentDriverId],
    references: [drivers.id],
  }),
  trips: many(trips),
  tokens: many(tokens),
  payments: many(payments),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  vehicle: one(vehicles, {
    fields: [trips.vehicleId],
    references: [vehicles.id],
  }),
  customer: one(customers, {
    fields: [trips.customerId],
    references: [customers.id],
  }),
  driver: one(drivers, {
    fields: [trips.driverId],
    references: [drivers.id],
  }),
  tokens: many(tokens),
  payment: one(payments, {
    fields: [trips.id],
    references: [payments.tripId],
  }),
}));

export const tokensRelations = relations(tokens, ({ one }) => ({
  trip: one(trips, {
    fields: [tokens.tripId],
    references: [trips.id],
  }),
  vehicle: one(vehicles, {
    fields: [tokens.vehicleId],
    references: [vehicles.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  trip: one(trips, {
    fields: [payments.tripId],
    references: [trips.id],
  }),
  vehicle: one(vehicles, {
    fields: [payments.vehicleId],
    references: [vehicles.id],
  }),
  customer: one(customers, {
    fields: [payments.customerId],
    references: [customers.id],
  }),
}));
