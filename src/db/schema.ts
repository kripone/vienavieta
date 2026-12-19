import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  date,
} from "drizzle-orm/pg-core";

// ---------- uzskaitījumi ----------
export const userRole = pgEnum("user_role", ["user", "moderator", "admin"]);
export const vehicleClass = pgEnum("vehicle_class", ["car", "moto", "camper", "van", "truck"]);
export const listingKind = pgEnum("listing_kind", ["vehicle", "property"]);
export const listingStatus = pgEnum("listing_status", ["active", "pending", "hidden", "sold", "deleted"]);
export const listingSource = pgEnum("listing_source", ["own", "ss.com", "reklama.lv", "mm.lv", "city24.lv", "auto24.lv", "autoplius.lt", "aruodas.lt", "zip.lv", "pp.lv", "finder.porsche.com", "bravo-auto.lv", "veho.lv", "mollerauto.lv", "toyota.lv", "lexus.lv", "cars.bmwwess.lv"]);
/** "dealer" = auto salons, "agency" = nekustamo īpašumu aģentūra */
export const sellerType = pgEnum("seller_type", ["private", "dealer", "agency"]);
export const dealType = pgEnum("deal_type", ["sell", "rent", "day", "buy"]);
export const regionKind = pgEnum("region_kind", ["city", "municipality"]);
export const country = pgEnum("country", ["LV", "LT"]);
export const reportReason = pgEnum("report_reason", ["spam", "fraud", "sold", "wrong", "dup", "bad"]);
export const reportStatus = pgEnum("report_status", ["open", "dismissed", "actioned"]);
export const promotionType = pgEnum("promotion_type", ["bump", "highlight", "top"]);

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ---------- lietotāji un pieteikšanās (Better Auth tabulas) ----------
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull().default(""),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  phone: text("phone"),
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  /** Identitāte apstiprināta ar Smart-ID vai eParakstu */
  identityVerifiedAt: timestamp("identity_verified_at", { withTimezone: true }),
  role: userRole("role").notNull().default("user"),
  sellerType: sellerType("seller_type").notNull().default("private"),
  /** Saloniem un aģentūrām: nosaukums, kas redzams sludinājumos */
  companyName: text("company_name"),
  blockedAt: timestamp("blocked_at", { withTimezone: true }),
  locale: text("locale").notNull().default("lv"),
  /** E-pasts, ja favorītos saglabātam sludinājumam samazinās cena. */
  notifyPriceDrops: boolean("notify_price_drops").notNull().default(true),
  /** Paziņojums telefonā/pārlūkā (push), ja favorītos saglabātam sludinājumam samazinās cena. */
  pushPriceDrops: boolean("push_price_drops").notNull().default(true),
  /** Telegram čats, uz kuru sūtīt paziņojumus (piesaista caur bota /start saiti). */
  telegramChatId: text("telegram_chat_id"),
  /** Telegram lietotājvārds (rādām iestatījumos; var būt bez @). */
  telegramUsername: text("telegram_username"),
  /** Telegram ziņa, ja favorītos saglabātam sludinājumam samazinās cena. */
  telegramPriceDrops: boolean("telegram_price_drops").notNull().default(true),
  /** Vienreizējs piesaistes kods (t.me/<bots>?start=<kods>); derīgs līdz telegram_link_expires. */
  telegramLinkToken: text("telegram_link_token"),
  telegramLinkExpires: timestamp("telegram_link_expires", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Pieteikšanās veidi: Google, Facebook, Apple u.c. (viens lietotājs var būt piesaistījis vairākus) */
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId), uniqueIndex("accounts_provider_uq").on(t.providerId, t.accountId)],
);

/** Vienreizējie kodi: e-pasta pieteikšanās saites u.c. */
export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

// ---------- vietas ----------
export const regions = pgTable("regions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  kind: regionKind("kind").notNull(),
  country: country("country").notNull().default("LV"),
});

export const places = pgTable(
  "places",
  {
    id: serial("id").primaryKey(),
    regionId: integer("region_id").notNull().references(() => regions.id),
    name: text("name").notNull(),
    lat: doublePrecision("lat").notNull(),
    lon: doublePrecision("lon").notNull(),
    /** "area" (apkaime), "town" (pilsēta), "parish" (pagasts), "village" (ciems); null = vecs ieraksts */
    kind: text("kind"),
    /** ciemam: pagasts, kurā tas atrodas */
    parentId: integer("parent_id"),
    /** VZD adrešu reģistra kods (pilsētām, pagastiem, ciemiem) */
    code: text("code").unique(),
  },
  (t) => [uniqueIndex("places_region_name_uq").on(t.regionId, t.name), index("places_parent_idx").on(t.parentId)],
);

// ---------- transporta katalogs ----------
export const makes = pgTable(
  "makes",
  {
    id: serial("id").primaryKey(),
    vehicleClass: vehicleClass("vehicle_class").notNull(),
    name: text("name").notNull(),
    popular: boolean("popular").notNull().default(false),
  },
  (t) => [uniqueIndex("makes_class_name_uq").on(t.vehicleClass, t.name)],
);

export const models = pgTable(
  "models",
  {
    id: serial("id").primaryKey(),
    makeId: integer("make_id").notNull().references(() => makes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("models_make_name_uq").on(t.makeId, t.name)],
);

// ---------- sludinājumi ----------
export const listings = pgTable(
  "listings",
  {
    id: id(),
    kind: listingKind("kind").notNull(),
    status: listingStatus("status").notNull().default("active"),
    source: listingSource("source").notNull().default("own"),
    /** Saite uz oriģinālo sludinājumu citā portālā (ievāktajiem) */
    externalUrl: text("external_url"),
    externalId: text("external_id"),
    /** Ārējā sludinājuma sīktēla adrese oriģinālajā serverī (rādām no turienes, neglabājam) */
    externalThumbUrl: text("external_thumb_url"),
    /** Salona plūsmas sludinājumiem: bilžu adreses salona serverī (rādām no turienes) un plūsmas ID */
    /** Transporta aprīkojums "Grupa|Elements" (ss.com sludinājuma lapā atzīmētie; salonu plūsmās) */
    features: text("features").array().notNull().default(sql`'{}'::text[]`),
    seats: smallint("seats"),
    /** Tehniskā apskate līdz, piem. "09.2027" */
    inspectionUntil: text("inspection_until"),
    remotePhotos: text("remote_photos").array().notNull().default(sql`'{}'::text[]`),
    /** fakti no pārdevēja apraksta (src/lib/seller-facts.ts atslēgas, piem. "one_owner", "imported:DE"); aprakstu neglabājam */
    sellerFacts: text("seller_facts").array().notNull().default(sql`'{}'::text[]`),
    feedId: integer("feed_id"),
    /** Vienāda vērtība sludinājumiem, kas apraksta to pašu objektu dažādos portālos */
    groupKey: text("group_key"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    /** Cena veselos eiro */
    price: integer("price").notNull(),
    /** Sākuma cena, ja cena mainīta (null = nav mainīta); cenu kritumu kārtošanai */
    firstPrice: integer("first_price"),
    placeId: integer("place_id").references(() => places.id),
    /** Iela un mājas numurs (ārējiem īpašumiem no saraksta), ģeokodēšanai */
    address: text("address"),
    /** Koordinātu precizitāte: "place" (vietas centrs) vai "street" (ģeokodēta adrese) */
    geoPrecision: text("geo_precision"),
    /** Kad ārējā sludinājuma lapa atvērta pilsētas noteikšanai (ss.com transports; katra tikai vienreiz) */
    detailCheckedAt: timestamp("detail_checked_at", { withTimezone: true }),
    lat: doublePrecision("lat"),
    lon: doublePrecision("lon"),
    contactPhone: text("contact_phone"),
    contactEmail: text("contact_email"),

    // transports
    vehicleClass: vehicleClass("vehicle_class"),
    makeId: integer("make_id").references(() => makes.id),
    modelId: integer("model_id").references(() => models.id),
    /** Ja markas vai modeļa nav katalogā */
    makeText: text("make_text"),
    modelText: text("model_text"),
    /** komplektācija (BMW M Sport, Mercedes AMG Line, Kia GT Line…), src/lib/trims.ts */
    trim: text("trim"),
    year: smallint("year"),
    mileageKm: integer("mileage_km"),
    fuel: text("fuel"),
    gearbox: text("gearbox"),
    body: text("body"),
    engineL: numeric("engine_l", { precision: 4, scale: 2 }),
    powerKw: smallint("power_kw"),
    /** akumulatora ietilpība kWh (elektroauto, plug-in hibrīdi; src/lib/battery.ts) */
    batteryKwh: smallint("battery_kwh"),
    /** bojājumi pēc portāla atzīmes (autoplius „Defekti”: „Sists”, „Dzinēja defekts”…; vairāki – ar komatu); null = nav norādīts */
    defects: text("defects"),
    drive: text("drive"),
    color: text("color"),
    vin: text("vin"),
    /** autoplius publiskie tehniskie dati (2026-12-18): durvju skaits (lielākais no „4/5”) */
    doors: smallint("doors"),
    /** stūres puse: "left" | "right" */
    steering: text("steering"),
    /** piem. "Euro 6" */
    euroStandard: text("euro_standard"),
    /** CO₂ izmeši g/km */
    co2: smallint("co2"),
    /** pašmasa kg */
    curbWeightKg: smallint("curb_weight_kg"),
    /** riteņu diska izmērs, piem. "R18" */
    wheelSize: text("wheel_size"),
    /** pirmā reģistrācija "MM.YYYY" */
    firstRegistration: text("first_registration"),
    /** pirmās reģistrācijas valsts ISO kods (COUNTRY_NAMES) */
    firstRegCountry: text("first_reg_country"),
    /** degvielas patēriņš l/100 km pēc ražotāja datiem (autoplius „Ražotāja dati”): pilsētā, ārpus pilsētas, vidējais */
    fuelCity: numeric("fuel_city", { precision: 4, scale: 1 }),
    fuelHighway: numeric("fuel_highway", { precision: 4, scale: 1 }),
    fuelCombined: numeric("fuel_combined", { precision: 4, scale: 1 }),
    /** elektroauto nobraukums ar uzlādi pēc WLTP (src/content/ev-range.ts; aizpilda fona darbs ev-range-sync.ts) */
    evRangeMin: smallint("ev_range_min"),
    evRangeMax: smallint("ev_range_max"),

    // nekustamais īpašums
    propertyType: text("property_type"),
    deal: dealType("deal"),
    rooms: smallint("rooms"),
    areaM2: numeric("area_m2", { precision: 10, scale: 1 }),
    landM2: integer("land_m2"),
    floor: smallint("floor"),
    floors: smallint("floors"),
    series: text("series"),
    material: text("material"),
    heating: text("heating"),
    condition: text("condition"),
    builtYear: smallint("built_year"),
    /** Attālums (m, taisnā līnijā) līdz tuvākajam objektam (OSM / GTFS), null = nav 1,5 km rādiusā vai nav ielas precizitātes.
     *  Aizpilda src/lib/nearby-sync.ts meklēšanas filtram `near` (2026-12-19). */
    distStop: smallint("dist_stop"),
    distSchool: smallint("dist_school"),
    distKindergarten: smallint("dist_kindergarten"),
    distShop: smallint("dist_shop"),
    distPark: smallint("dist_park"),
    /** Ēkas energoefektivitātes klase no BIS sertifikāta (A+…G), filtram `eclass` */
    energyClass: text("energy_class"),
    nearbyAt: timestamp("nearby_at", { withTimezone: true }),
    /** VZD kadastrs (src/lib/importers/cadastre.ts): mājām/zemei – īpašuma kadastra numurs (ja adresē viens),
     *  dzīvokļiem – ēkas kadastra apzīmējums (dzīvokļa numura sludinājumā nav) */
    cadNr: text("cad_nr"),
    cadBuilding: text("cad_building"),
    purpose: text("purpose"),
    amenities: text("amenities").array().notNull().default(sql`'{}'::text[]`),

    // izcelšana
    topUntil: timestamp("top_until", { withTimezone: true }),
    highlightUntil: timestamp("highlight_until", { withTimezone: true }),
    bumpedAt: timestamp("bumped_at", { withTimezone: true }),

    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("listings_feed_idx").on(t.status, t.kind, t.createdAt),
    index("listings_price_idx").on(t.price),
    index("listings_place_idx").on(t.placeId),
    index("listings_vehicle_idx").on(t.vehicleClass, t.makeId, t.modelId, t.year),
    index("listings_trim_idx").on(t.makeId, t.trim).where(sql`${t.trim} is not null`),
    index("listings_battery_idx").on(t.batteryKwh).where(sql`${t.batteryKwh} is not null`),
    index("listings_property_idx").on(t.propertyType, t.deal),
    index("listings_user_idx").on(t.userId),
    index("listings_group_idx").on(t.groupKey),
    // "Jaunākie" kārtojums aktīvajiem (bez pilnas kārtošanas katrā lapā)
    index("listings_fresh_idx").on(sql`greatest(${t.createdAt}, coalesce(${t.bumpedAt}, ${t.createdAt})) desc`, t.id.desc()).where(sql`${t.status} = 'active'`),
    index("listings_top_idx").on(t.topUntil).where(sql`${t.topUntil} is not null`),
    uniqueIndex("listings_external_uq").on(t.source, t.externalId),
  ],
);

export const listingPhotos = pgTable(
  "listing_photos",
  {
    id: id(),
    /** Tukšs, kamēr bilde ir augšupielādēta, bet sludinājums vēl nav saglabāts */
    listingId: text("listing_id").references(() => listings.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Atslēga failu krātuvē: pilna izmēra bilde (max 1600 px) */
    storageKey: text("storage_key").notNull(),
    /** Sīktēls sarakstiem (max 480 px) */
    thumbKey: text("thumb_key").notNull(),
    position: smallint("position").notNull().default(0),
    width: smallint("width"),
    height: smallint("height"),
    createdAt: createdAt(),
  },
  (t) => [index("photos_listing_idx").on(t.listingId, t.position), index("photos_user_idx").on(t.userId)],
);

export const priceHistory = pgTable(
  "price_history",
  {
    id: serial("id").primaryKey(),
    listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    price: integer("price").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("price_history_listing_idx").on(t.listingId, t.changedAt)],
);

// ---------- lietotāju darbības ----------
export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    /** Cena brīdī, kad sludinājums saglabāts (cenu krituma paziņojumiem). */
    priceAtSave: integer("price_at_save"),
    /** Cena, par kuru pēdējo reizi sūtīts cenu krituma paziņojums. */
    notifiedPrice: integer("notified_price"),
    /** Privāta piezīme (redz tikai pats lietotājs) un statuss (FAVORITE_STAGES). */
    note: text("note"),
    stage: text("stage"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listingId] })],
);

/** „Līdzīgs auto lētāk” (2026-12-11): kuriem sludinājumiem lietotājam jau sūtīts paziņojums (katru vienreiz). */
export const similarAlerts = pgTable(
  "similar_alerts",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    /** favorīts, kuram atrasts lētākais līdzinieks */
    favoriteId: text("favorite_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listingId] })],
);

/** Favorītu saraksta kopīgošana ar saiti (/saraksts/<token>); atsauc ar revokedAt. Privātās piezīmes kopīgotajā skatā nerāda. */
export const favoriteShares = pgTable("favorite_shares", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Kopīgotā saraksta skatītāju vērtējumi un komentāri (bez reģistrācijas; visitorKey = nejauša atslēga pārlūkā). */
export const shareReactions = pgTable(
  "share_reactions",
  {
    id: id(),
    shareId: text("share_id").notNull().references(() => favoriteShares.id, { onDelete: "cascade" }),
    listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    visitorKey: text("visitor_key").notNull(),
    name: text("name").notNull(),
    vote: text("vote"),
    comment: text("comment"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("share_reactions_one_idx").on(t.shareId, t.listingId, t.visitorKey)],
);

export const savedSearches = pgTable(
  "saved_searches",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Filtru vērtības tādā pašā formā kā meklēšanas URL parametri */
    filters: jsonb("filters").notNull().$type<Record<string, string | string[]>>(),
    notifyEmail: boolean("notify_email").notNull().default(true),
    /** "hourly" | "daily", sk. NOTIFY_FREQUENCIES */
    frequency: text("frequency").notNull().default("daily"),
    notifyPush: boolean("notify_push").notNull().default(false),
    /** Telegram ziņa par jauniem sludinājumiem (lietotājam jābūt piesaistītam čatam). */
    notifyTelegram: boolean("notify_telegram").notNull().default(false),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastNotifiedAt: timestamp("last_notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("saved_searches_user_idx").on(t.userId)],
);

export const reports = pgTable(
  "reports",
  {
    id: id(),
    listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    reason: reportReason("reason").notNull(),
    note: text("note"),
    status: reportStatus("status").notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("reports_listing_user_uq").on(t.listingId, t.userId), index("reports_status_idx").on(t.status)],
);

// ---------- ziņas ----------
export const threads = pgTable(
  "threads",
  {
    id: id(),
    listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
    buyerId: text("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    sellerId: text("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    buyerReadAt: timestamp("buyer_read_at", { withTimezone: true }),
    sellerReadAt: timestamp("seller_read_at", { withTimezone: true }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("threads_listing_buyer_uq").on(t.listingId, t.buyerId), index("threads_seller_idx").on(t.sellerId)],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    threadId: text("thread_id").notNull().references(() => threads.id, { onDelete: "cascade" }),
    senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("messages_thread_idx").on(t.threadId, t.createdAt)],
);

// ---------- maksas pakalpojumi ----------
export const promotions = pgTable("promotions", {
  id: id(),
  listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: promotionType("type").notNull(),
  amountCents: integer("amount_cents").notNull(),
  /** Maksājuma ID no maksājumu sistēmas (Stripe, Montonio u.c.) */
  paymentRef: text("payment_ref"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  createdAt: createdAt(),
});

// ---------- failu glabāšana datubāzē (testa versijai bez ārējas krātuves) ----------
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const mediaObjects = pgTable("media_objects", {
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

// ---------- ārējo sludinājumu ievākšana ----------
/** Ievākšanas stāvoklis pa sadaļām (piem. "ss:cars"): kad pēdējo reizi pilnā un ātrā kārta. */
export const crawlState = pgTable("crawl_state", {
  name: text("name").primaryKey(),
  lastFullAt: timestamp("last_full_at", { withTimezone: true }),
  lastQuickAt: timestamp("last_quick_at", { withTimezone: true }),
  /** Pēdējās pilnās kārtas kopsavilkums (lapas, jauni, atjaunoti, paslēpti, kļūdas) */
  lastResult: jsonb("last_result").$type<Record<string, unknown>>(),
});

/**
 * Tirgus momentuzņēmums reizi dienā (tirgus tendencēm): mediāna un kvartiļi segmentā.
 * Segments: "car:<makeId>:<modelId>", "moto:<makeId>:<modelId>", "prop:<īpašuma veids>:<regionId>:<darījums>" (cena par m²).
 */
export const marketStats = pgTable(
  "market_stats",
  {
    day: date("day").notNull(),
    segment: text("segment").notNull(),
    median: integer("median").notNull(),
    p25: integer("p25").notNull(),
    p75: integer("p75").notNull(),
    n: integer("n").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.segment] }), index("market_stats_segment_idx").on(t.segment, t.day)],
);

/**
 * Mēneša „kāpumi un kritumi” raksta dati (src/lib/month-movers.ts): aprēķina vienreiz pēc mēneša beigām un glabā,
 * lai lapa neskaita ~45 s un publicētie skaitļi vairs nemainās.
 */
export const monthArticles = pgTable("month_articles", {
  ym: text("ym").primaryKey(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** AI meklētāja lietojuma uzskaite pa dienām (rīta kopsavilkumam un Gemini kvotas uzraudzībai). Diena pēc Rīgas laika. */
export const aiUsageDaily = pgTable("ai_usage_daily", {
  day: date("day").primaryKey(),
  requests: integer("requests").notNull().default(0),
  transcribes: integer("transcribes").notNull().default(0),
});

/** Ģeokodēšanas kešs: katra adrese tiek vaicāta tikai vienreiz (Google Geocoding API). */
export const geocodeCache = pgTable("geocode_cache", {
  query: text("query").primaryKey(),
  lat: doublePrecision("lat"),
  lon: doublePrecision("lon"),
  /** false: adrese netika atrasta pietiekami precīzi */
  ok: boolean("ok").notNull(),
  createdAt: createdAt(),
});

/**
 * VZD NĪTIS darījumi ar dzīvokļiem (atvērtie dati, CC BY 4.0, data.gov.lv "Darījumi ar telpu grupām").
 * Tikai veseli dzīvokļi (viens dzīvoklis darījumā, 1/1 daļa). Atjauno reizi mēnesī (src/lib/importers/vzd.ts).
 */
export const vzdDeals = pgTable(
  "vzd_deals",
  {
    dealId: integer("deal_id").primaryKey(),
    day: date("day").notNull(),
    amount: integer("amount").notNull(),
    areaM2: numeric("area_m2", { precision: 7, scale: 1 }).notNull(),
    rooms: integer("rooms"),
    floor: integer("floor"),
    floors: integer("floors"),
    builtYear: integer("built_year"),
    material: text("material"),
    /** Adrese bez dzīvokļa numura un indeksa, piem. "Kalna iela 13A, Rīga" */
    address: text("address").notNull(),
    /** Ielas nosaukums bez tipa + mājas numurs, piem. "kalna 13a" (sasaistei ar sludinājumu adresi) */
    houseKey: text("house_key").notNull(),
    /** Ielas pēdējais vārds + numurs, piem. "lejina-5" no "Paula Lejiņa iela 5" (saīsinātām ss.com adresēm) */
    houseTail: text("house_tail"),
    city: text("city"),
    buildingCadNr: text("building_cad_nr"),
    lat: doublePrecision("lat"),
    lon: doublePrecision("lon"),
  },
  (t) => [index("vzd_deals_house_idx").on(t.houseKey), index("vzd_deals_tail_idx").on(t.houseTail), index("vzd_deals_building_idx").on(t.buildingCadNr), index("vzd_deals_geo_idx").on(t.lat, t.lon)],
);

/**
 * Salonu/aģentūru sludinājumu plūsmas (XML/CSV/JSON pēc saites). Imports: src/lib/importers/dealer-feed.ts.
 * Sludinājumi tiek saglabāti kā salona paša (source "own", user_id = salons), external_id = "feed:<id>:<vienības id>".
 */
export const dealerFeeds = pgTable(
  "dealer_feeds",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** plūsmas saite vai "file:<nosaukums>" augšupielādētam failam */
    url: text("url").notNull(),
    /** augšupielādēta faila saturs (XML/CSV/JSON); saitei null */
    content: text("content"),
    /** "vehicle" | "property" — ja plūsmā nav norādīts katrai vienībai */
    kind: listingKind("kind").notNull().default("vehicle"),
    /**
     * null = salona/aģentūras plūsma (sludinājumi source "own", lietotāja vārdā).
     * Portāls (PARTNER_SOURCES, piem. "city24.lv") = portāla partneru plūsma, ko pievieno administrators:
     * sludinājumi ar šo avotu, tikai fakti + viens sīktēls + saite uz oriģinālu.
     */
    source: listingSource("source"),
    active: boolean("active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    lastResult: jsonb("last_result"),
    createdAt: createdAt(),
  },
  (t) => [index("dealer_feeds_user_idx").on(t.userId)],
);

/**
 * Push paziņojumu abonementi (Web Push, VAPID). Viens lietotājs var būt vairākās ierīcēs.
 * Sūtīšana: src/lib/push.ts; abonēšana: /api/push; servisa darbinieks public/sw.js.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Ierīces valoda paziņojumu tekstiem */
    locale: text("locale").notNull().default("lv"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/**
 * Kļūdu žurnāls (servera un pārlūka). Viena rinda katrai atšķirīgai kļūdai (fingerprint), count = cik reizes.
 * Ieraksta src/lib/errors.ts; apskate /moderacija?tab=kludas. IP adreses neglabājam.
 */
export const errorEvents = pgTable(
  "error_events",
  {
    id: id(),
    fingerprint: text("fingerprint").notNull().unique(),
    source: text("source").notNull(),
    message: text("message").notNull(),
    stack: text("stack"),
    url: text("url"),
    digest: text("digest"),
    userAgent: text("user_agent"),
    count: integer("count").notNull().default(1),
    resolved: boolean("resolved").notNull().default(false),
    firstAt: timestamp("first_at", { withTimezone: true }).notNull().defaultNow(),
    lastAt: timestamp("last_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("error_events_last_idx").on(t.lastAt)],
);

/**
 * Kuras adreses jau paziņotas Bing caur IndexNow (src/lib/indexnow.ts, ikdienas kārta): lai katru lapu
 * sūtītu vienreiz un atkārtoti tikai pēc INDEXNOW_RESEND_DAYS, nevis katru dienu.
 */
export const indexnowSent = pgTable("indexnow_sent", {
  url: text("url").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Lapu skaitu kešs (`cached()` `src/lib/search.ts`), lai pēc restarta vai izvietošanas pirmais apmeklētājs
 * vai meklētāja robots saņemtu pēdējo vērtību uzreiz, nevis gaidītu uz smagiem skaitiem.
 */
export const pageCache = pgTable("page_cache", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Automātiski atrastās komplektācijas, kuru nav `TRIMS` katalogā (src/lib/trims.ts): ievācēji tās pamana
 * portālu virsrakstos ("Black Line", "XY Sport"), un pēc `TRIM_AUTO_MIN` dažādiem sludinājumiem tās kļūst aktīvas
 * (atpazīšana, filtrs, pārdevēja forma). `make` = markas nosaukums kā `makes.name`.
 */
export const trimNames = pgTable(
  "trim_names",
  {
    id: serial("id").primaryKey(),
    make: text("make").notNull(),
    name: text("name").notNull(),
    seen: integer("seen").notNull().default(0),
    active: boolean("active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("trim_names_make_name_uq").on(t.make, t.name)],
);

/**
 * VIN pārbaudes atskaites (`src/lib/vin-check.ts`, lapa `/vin-parbaude`). VIN glabājam tikai kā jaucējvērtību
 * (`vin_hash`, sha256) un maskētu (`vin_masked`); atskaiti kešojam `VIN_CHECK.CACHE_DAYS`. `token` – privātā saite.
 */
export const vinReports = pgTable(
  "vin_reports",
  {
    id: serial("id").primaryKey(),
    vinHash: text("vin_hash").notNull(),
    vinMasked: text("vin_masked").notNull(),
    token: text("token").notNull(),
    report: jsonb("report").notNull().$type<Record<string, unknown>>(),
    searches: integer("searches").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("vin_reports_hash_idx").on(t.vinHash), uniqueIndex("vin_reports_token_uq").on(t.token)],
);

/** Apmeklējumu avoti pa dienām (src/app/api/visit): tikai apkopojums, bez IP un sīkdatnēm. */
export const visitsDaily = pgTable(
  "visits_daily",
  {
    day: date("day").notNull(),
    source: text("source").notNull(),
    medium: text("medium").notNull().default(""),
    campaign: text("campaign").notNull().default(""),
    path: text("path").notNull().default("/"),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.source, t.medium, t.campaign, t.path] })],
);

/**
 * LVĢMC plūdu karšu pārbaužu kešs (lietotājs 2026-12-18; src/lib/flood.ts): atslēga = koordinātas, noapaļotas līdz
 * 4 zīmēm (~10 m). result: { "spring:10": dziļuma klase 1–5 vai null, ... }. Atjauno pēc FLOOD.CACHE_DAYS.
 */
export const floodChecks = pgTable("flood_checks", {
  key: text("key").primaryKey(),
  result: jsonb("result").notNull().$type<Record<string, number | null>>(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Objekti tuvumā īpašuma atskaitei no OpenStreetMap (ODbL, © OpenStreetMap līdzautori; src/lib/importers/osm-pois.ts).
 * id = "n123"/"w456"/"r789" (OSM tips + id), kind = POI_KINDS atslēga. Atjauno reizi nedēļā, vecos dzēš pēc kārtas.
 */
export const pois = pgTable(
  "pois",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    name: text("name"),
    lat: doublePrecision("lat").notNull(),
    lon: doublePrecision("lon").notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pois_geo_idx").on(t.lat, t.lon), index("pois_kind_idx").on(t.kind)],
);

/**
 * Sabiedriskā transporta pieturas no GTFS (Rīgas Satiksme, ATD; CC0; src/lib/importers/gtfs.ts).
 * modes: bus | trolley | tram | rail | coach; routes – „veids:numurs” (piem. „trolley:3”); departures – atiešanas parastā darbdienā.
 */
export const transitStops = pgTable(
  "transit_stops",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    name: text("name").notNull(),
    lat: doublePrecision("lat").notNull(),
    lon: doublePrecision("lon").notNull(),
    modes: text("modes").array().notNull().default(sql`'{}'::text[]`),
    routes: text("routes").array().notNull().default(sql`'{}'::text[]`),
    departures: integer("departures").notNull().default(0),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transit_stops_geo_idx").on(t.lat, t.lon)],
);

/**
 * Ēku energosertifikāti no BIS (data.gov.lv, CC0; src/lib/importers/energy-certs.ts). Sasaiste ar sludinājumu pēc
 * mājas atslēgas (houseKey, kā VZD) un adreses teksta (pilsēta/pagasts).
 */
export const energyCerts = pgTable(
  "energy_certs",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    valid: boolean("valid").notNull(),
    issued: date("issued"),
    validTo: date("valid_to"),
    address: text("address").notNull(),
    addrSlug: text("addr_slug").notNull(),
    houseKey: text("house_key").notNull(),
    buildingType: text("building_type"),
    energyClass: text("energy_class"),
    heatingKwhM2: real("heating_kwh_m2"),
    primaryKwhM2: real("primary_kwh_m2"),
    builtYear: smallint("built_year"),
    rebuiltYear: smallint("rebuilt_year"),
    floors: smallint("floors"),
    areaM2: real("area_m2"),
  },
  (t) => [index("energy_certs_house_idx").on(t.houseKey)],
);

/**
 * VZD Kadastra informācijas sistēmas atvērtie teksta dati (CC BY 4.0, data.gov.lv), viena rinda katram īpašumam.
 * Novērtējumam pēc kadastra numura un sludinājumu sasaistei; ielādē src/lib/importers/cadastre.ts (mājas datorā, reizi mēnesī).
 * Īpašnieku datu atvērtajos datos nav.
 */
export const cadProps = pgTable("cad_props", {
  /** īpašuma kadastra numurs (11 cipari) */
  proNr: text("pro_nr").primaryKey(),
  /** "Zemes un būvju īpašums" | "Dzīvokļa īpašums" | "Būvju īpašums" | … */
  kind: text("kind").notNull(),
  /** galvenā objekta adrese (dzīvoklim ar dzīvokļa numuru) */
  address: text("address"),
  /** galvenā objekta apzīmējums: telpu grupa (17) vai zemes vienība (11) */
  mainObj: text("main_obj"),
  /** ēkas apzīmējums (14): dzīvoklim – māja, mājai – lielākā ēka */
  buildingNr: text("building_nr"),
  landM2: integer("land_m2"),
  flatM2: numeric("flat_m2", { precision: 8, scale: 1 }),
  buildingM2: numeric("building_m2", { precision: 9, scale: 1 }),
  floor: smallint("floor"),
  floors: smallint("floors"),
  builtYear: smallint("built_year"),
  buildingUse: text("building_use"),
  landUse: text("land_use"),
  /** universālā (ja nav – fiskālā) kadastrālā vērtība, € */
  cadValue: integer("cad_value"),
  cadValueType: text("cad_value_type"),
});
