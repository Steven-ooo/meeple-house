-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLIENTE', 'RECEPCIONISTA', 'ADMINISTRADOR');

-- CreateEnum
CREATE TYPE "BookingState" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'ATENDIDA', 'FINALIZADA', 'CANCELADA', 'NO_ASISTIO');

-- CreateEnum
CREATE TYPE "CopyState" AS ENUM ('DISPONIBLE', 'EN_USO', 'ALQUILADA', 'REVISION', 'INACTIVA');

-- CreateEnum
CREATE TYPE "RentalState" AS ENUM ('SOLICITADO', 'ACTIVO', 'DEVUELTO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "PaymentState" AS ENUM ('PENDIENTE', 'VALIDADO', 'ANULADO', 'REEMBOLSO_PENDIENTE', 'REEMBOLSADO');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('ADELANTO', 'SALDO', 'ALQUILER', 'GARANTIA', 'EVENTO', 'DEUDA');

-- CreateEnum
CREATE TYPE "EnrollmentState" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CLIENTE',
    "phone" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Game" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "rules" TEXT NOT NULL DEFAULT '',
    "image" TEXT NOT NULL DEFAULT '/art/adventure.png',
    "category" TEXT NOT NULL,
    "minPlayers" INTEGER NOT NULL,
    "maxPlayers" INTEGER NOT NULL,
    "minutes" INTEGER NOT NULL,
    "difficulty" TEXT NOT NULL,
    "local" BOOLEAN NOT NULL DEFAULT true,
    "rentable" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Copy" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "state" "CopyState" NOT NULL DEFAULT 'DISPONIBLE',
    "notes" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Copy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Table" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Table_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "gameId" TEXT,
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3) NOT NULL,
    "people" INTEGER NOT NULL,
    "total" DECIMAL(10,2) NOT NULL,
    "deposit" DECIMAL(10,2) NOT NULL,
    "balance" DECIMAL(10,2) NOT NULL,
    "state" "BookingState" NOT NULL DEFAULT 'PENDIENTE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameSession" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "actualStart" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualEnd" TIMESTAMPTZ(3),

    CONSTRAINT "GameSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameUse" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "copyId" TEXT NOT NULL,
    "deliveredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returnedAt" TIMESTAMPTZ(3),

    CONSTRAINT "GameUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rental" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "copyId" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "deposit" DECIMAL(10,2) NOT NULL,
    "lateRate" DECIMAL(10,2) NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 3,
    "deliveredAt" TIMESTAMPTZ(3),
    "dueAt" TIMESTAMPTZ(3),
    "returnedAt" TIMESTAMPTZ(3),
    "penalty" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "debt" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "state" "RentalState" NOT NULL DEFAULT 'SOLICITADO',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hold" (
    "id" TEXT NOT NULL,
    "copyId" TEXT NOT NULL,
    "bookingId" TEXT,
    "rentalId" TEXT,
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Hold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Guarantee" (
    "id" TEXT NOT NULL,
    "rentalId" TEXT NOT NULL,
    "received" DECIMAL(10,2) NOT NULL,
    "deductions" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "refundable" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "returned" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "settled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Guarantee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "rentalId" TEXT,
    "enrollmentId" TEXT,
    "kind" "PaymentKind" NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'POR_DEFINIR',
    "amount" DECIMAL(10,2) NOT NULL,
    "state" "PaymentState" NOT NULL DEFAULT 'PENDIENTE',
    "validatedById" TEXT,
    "validatedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "image" TEXT NOT NULL DEFAULT '/art/game-placeholder.svg',
    "start" TIMESTAMPTZ(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "state" "EnrollmentState" NOT NULL DEFAULT 'PENDIENTE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "rentalId" TEXT,
    "sessionId" TEXT,
    "copyId" TEXT,
    "description" TEXT NOT NULL,
    "charge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rate" (
    "id" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "effectiveAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Audit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");

-- CreateIndex
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

-- CreateIndex
CREATE INDEX "Game_category_active_idx" ON "Game"("category", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Copy_code_key" ON "Copy"("code");

-- CreateIndex
CREATE INDEX "Copy_gameId_state_idx" ON "Copy"("gameId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "Table_code_key" ON "Table"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_code_key" ON "Booking"("code");

-- CreateIndex
CREATE INDEX "Booking_tableId_start_end_idx" ON "Booking"("tableId", "start", "end");

-- CreateIndex
CREATE INDEX "Booking_clientId_state_idx" ON "Booking"("clientId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "GameSession_bookingId_key" ON "GameSession"("bookingId");

-- CreateIndex
CREATE INDEX "GameUse_copyId_returnedAt_idx" ON "GameUse"("copyId", "returnedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Rental_code_key" ON "Rental"("code");

-- CreateIndex
CREATE INDEX "Rental_clientId_state_idx" ON "Rental"("clientId", "state");

-- CreateIndex
CREATE INDEX "Rental_dueAt_idx" ON "Rental"("dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "Hold_bookingId_key" ON "Hold"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "Hold_rentalId_key" ON "Hold"("rentalId");

-- CreateIndex
CREATE INDEX "Hold_copyId_active_start_end_idx" ON "Hold"("copyId", "active", "start", "end");

-- CreateIndex
CREATE UNIQUE INDEX "Guarantee_rentalId_key" ON "Guarantee"("rentalId");

-- CreateIndex
CREATE INDEX "Payment_userId_state_idx" ON "Payment"("userId", "state");

-- CreateIndex
CREATE INDEX "Payment_bookingId_idx" ON "Payment"("bookingId");

-- CreateIndex
CREATE INDEX "Payment_rentalId_idx" ON "Payment"("rentalId");

-- CreateIndex
CREATE INDEX "Payment_enrollmentId_idx" ON "Payment"("enrollmentId");

-- CreateIndex
CREATE INDEX "Event_start_active_idx" ON "Event"("start", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_eventId_userId_key" ON "Enrollment"("eventId", "userId");

-- CreateIndex
CREATE INDEX "Audit_entity_entityId_idx" ON "Audit"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Copy" ADD CONSTRAINT "Copy_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "Table"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameUse" ADD CONSTRAINT "GameUse_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameUse" ADD CONSTRAINT "GameUse_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "Copy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "Copy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hold" ADD CONSTRAINT "Hold_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "Copy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hold" ADD CONSTRAINT "Hold_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hold" ADD CONSTRAINT "Hold_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Guarantee" ADD CONSTRAINT "Guarantee_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_validatedById_fkey" FOREIGN KEY ("validatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "Copy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Audit" ADD CONSTRAINT "Audit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Integridad adicional no expresable en el esquema Prisma.
ALTER TABLE "Payment" ADD CONSTRAINT "payment_exactly_one_owner" CHECK (num_nonnulls("bookingId", "rentalId", "enrollmentId") = 1);
ALTER TABLE "Payment" ADD CONSTRAINT "payment_kind_matches_owner" CHECK (("bookingId" IS NOT NULL AND kind IN ('ADELANTO','SALDO')) OR ("rentalId" IS NOT NULL AND kind IN ('ALQUILER','GARANTIA','DEUDA')) OR ("enrollmentId" IS NOT NULL AND kind='EVENTO'));
ALTER TABLE "Payment" ADD CONSTRAINT "payment_amount_nonnegative" CHECK (amount >= 0);
ALTER TABLE "Hold" ADD CONSTRAINT "hold_exactly_one_owner" CHECK (num_nonnulls("bookingId", "rentalId") = 1);
ALTER TABLE "Hold" ADD CONSTRAINT "hold_valid_interval" CHECK ("end" > "start");
ALTER TABLE "Booking" ADD CONSTRAINT "booking_valid_interval" CHECK ("end" > "start" AND people > 0 AND total >= 0 AND deposit >= 0 AND balance >= 0);
ALTER TABLE "Game" ADD CONSTRAINT "game_players_valid" CHECK ("maxPlayers" >= "minPlayers" AND "minPlayers" > 0 AND minutes > 0);
ALTER TABLE "Event" ADD CONSTRAINT "event_capacity_valid" CHECK (capacity > 0 AND price >= 0);
ALTER TABLE "Table" ADD CONSTRAINT "table_capacity_valid" CHECK (capacity > 0);
ALTER TABLE "Guarantee" ADD CONSTRAINT "guarantee_balances_valid" CHECK (received >= 0 AND deductions >= 0 AND refundable >= 0 AND returned >= 0 AND deductions + returned <= received);
CREATE UNIQUE INDEX "payment_single_booking_kind" ON "Payment" ("bookingId",kind) WHERE "bookingId" IS NOT NULL;
CREATE UNIQUE INDEX "payment_single_rental_kind" ON "Payment" ("rentalId",kind) WHERE "rentalId" IS NOT NULL;
