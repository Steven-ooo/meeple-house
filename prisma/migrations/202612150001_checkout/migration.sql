
-- AlterEnum
ALTER TYPE "CopyState" ADD VALUE 'RESERVADA';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RentalState" ADD VALUE 'RESERVADO';
ALTER TYPE "RentalState" ADD VALUE 'NO_RECOGIDO';
ALTER TYPE "RentalState" ADD VALUE 'PERDIDO';

-- DropIndex
DROP INDEX "Hold_bookingId_key";

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "destination" TEXT,
ADD COLUMN     "receipt" TEXT,
ADD COLUMN     "reference" TEXT,
ADD COLUMN     "refundAmount" DECIMAL(10,2),
ADD COLUMN     "refundedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Rental" ADD COLUMN     "expires" TIMESTAMPTZ(3),
ADD COLUMN     "pickup" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "Slide" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "accent" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "cta" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Slide_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Rental_expires_idx" ON "Rental"("expires");


CREATE INDEX "Hold_booking_idx" ON "Hold"("bookingId");
UPDATE "Rental" SET expires=now() WHERE state='SOLICITADO';
UPDATE "Guarantee" SET refundable=0 WHERE settled;
UPDATE "Payment" p SET state='REEMBOLSO_PENDIENTE',"refundAmount"=g.refundable FROM "Guarantee" g WHERE p."rentalId"=g."rentalId" AND p.kind='GARANTIA' AND g.refundable>0 AND NOT g.settled;
UPDATE "Payment" SET receipt='MH-'||upper(substr(md5(id),1,12)) WHERE state IN ('VALIDADO','REEMBOLSADO','REEMBOLSO_PENDIENTE');
INSERT INTO "Slide" VALUES
('s1','Tu próxima','partida.','JUEGOS DE MESA EN LIMA','Encuentra un juego para tu grupo y descubre nuevas formas de compartir la mesa.','/juegos','EXPLORAR JUEGOS','/art/club.webp',1,true),
('s2','Una mesa,','mil historias.','TU LUGAR EN EL TABLERO','Reserva tres horas de juego y elige hasta tres juegos para tu mesa.','/reservar','RESERVAR MESA','/art/club.webp',2,true),
('s3','Lleva contigo','la aventura.','LA PARTIDA SIGUE EN CASA','Elige un juego, recógelo en el local y disfrútalo durante 3 días.','/alquileres','ALQUILAR JUEGO','/art/club.webp',3,true),
('s4','Ven a jugar','en comunidad.','EVENTOS Y TORNEOS','Conoce nuevos jugadores en nuestras partidas guiadas y torneos.','/eventos','VER EVENTOS','/art/club.webp',4,true);
