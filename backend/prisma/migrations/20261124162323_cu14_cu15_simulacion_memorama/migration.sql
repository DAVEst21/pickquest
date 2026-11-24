-- CreateEnum
CREATE TYPE "CalidadDecision" AS ENUM ('RECOMENDADA', 'ACEPTABLE', 'INADECUADA');

-- CreateEnum
CREATE TYPE "LadoCarta" AS ENUM ('REQUERIMIENTO', 'CRITERIO');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Mecanica" ADD VALUE 'SIMULACION_TURNOS';
ALTER TYPE "Mecanica" ADD VALUE 'MEMORAMA';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TipoPista" ADD VALUE 'DECISION_DESCARTADA';
ALTER TYPE "TipoPista" ADD VALUE 'PAR_REVELADO';

-- AlterTable
ALTER TABLE "uso_ayuda" ADD COLUMN     "decisionId" INTEGER,
ADD COLUMN     "parId" INTEGER;

-- CreateTable
CREATE TABLE "proyecto_simulado" (
    "retoId" INTEGER NOT NULL,
    "nombreProyecto" TEXT NOT NULL,
    "contexto" TEXT NOT NULL,
    "modeloAdecuado" "ModeloCicloVida" NOT NULL,
    "explicacionModelo" TEXT NOT NULL,
    "presupuestoInicial" INTEGER NOT NULL,
    "tiempoInicial" INTEGER NOT NULL,
    "satisfaccionInicial" INTEGER NOT NULL,

    CONSTRAINT "proyecto_simulado_pkey" PRIMARY KEY ("retoId")
);

-- CreateTable
CREATE TABLE "evento_turno" (
    "id" SERIAL NOT NULL,
    "retoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,

    CONSTRAINT "evento_turno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_turno" (
    "id" SERIAL NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL,
    "texto" TEXT NOT NULL,
    "consecuencia" TEXT NOT NULL,
    "calidad" "CalidadDecision" NOT NULL,
    "explicacion" TEXT NOT NULL,
    "deltaPresupuesto" INTEGER NOT NULL,
    "deltaTiempo" INTEGER NOT NULL,
    "deltaSatisfaccion" INTEGER NOT NULL,

    CONSTRAINT "decision_turno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respuesta_simulacion" (
    "intentoId" INTEGER NOT NULL,
    "modeloElegido" "ModeloCicloVida",
    "presupuesto" INTEGER NOT NULL,
    "tiempo" INTEGER NOT NULL,
    "satisfaccion" INTEGER NOT NULL,
    "fracasado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "respuesta_simulacion_pkey" PRIMARY KEY ("intentoId")
);

-- CreateTable
CREATE TABLE "decision_tomada" (
    "intentoId" INTEGER NOT NULL,
    "turno" INTEGER NOT NULL,
    "decisionId" INTEGER NOT NULL,
    "presupuesto" INTEGER NOT NULL,
    "tiempo" INTEGER NOT NULL,
    "satisfaccion" INTEGER NOT NULL,

    CONSTRAINT "decision_tomada_pkey" PRIMARY KEY ("intentoId","turno")
);

-- CreateTable
CREATE TABLE "memorama" (
    "retoId" INTEGER NOT NULL,
    "intentosMaximos" INTEGER NOT NULL,

    CONSTRAINT "memorama_pkey" PRIMARY KEY ("retoId")
);

-- CreateTable
CREATE TABLE "par_memorama" (
    "id" SERIAL NOT NULL,
    "retoId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL,
    "requerimiento" TEXT NOT NULL,
    "criterio" TEXT NOT NULL,
    "explicacion" TEXT NOT NULL,

    CONSTRAINT "par_memorama_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carta_intento" (
    "intentoId" INTEGER NOT NULL,
    "posicion" INTEGER NOT NULL,
    "parId" INTEGER NOT NULL,
    "lado" "LadoCarta" NOT NULL,

    CONSTRAINT "carta_intento_pkey" PRIMARY KEY ("intentoId","posicion")
);

-- CreateTable
CREATE TABLE "respuesta_memorama" (
    "intentoId" INTEGER NOT NULL,
    "cartaPendiente" INTEGER,
    "intentosUsados" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "respuesta_memorama_pkey" PRIMARY KEY ("intentoId")
);

-- CreateTable
CREATE TABLE "volteo_memorama" (
    "id" SERIAL NOT NULL,
    "intentoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "posicionA" INTEGER NOT NULL,
    "posicionB" INTEGER NOT NULL,
    "esPar" BOOLEAN NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "volteo_memorama_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "evento_turno_retoId_numero_key" ON "evento_turno"("retoId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "decision_turno_eventoId_orden_key" ON "decision_turno"("eventoId", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "par_memorama_retoId_orden_key" ON "par_memorama"("retoId", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "volteo_memorama_intentoId_numero_key" ON "volteo_memorama"("intentoId", "numero");

-- AddForeignKey
ALTER TABLE "uso_ayuda" ADD CONSTRAINT "uso_ayuda_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "decision_turno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uso_ayuda" ADD CONSTRAINT "uso_ayuda_parId_fkey" FOREIGN KEY ("parId") REFERENCES "par_memorama"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proyecto_simulado" ADD CONSTRAINT "proyecto_simulado_retoId_fkey" FOREIGN KEY ("retoId") REFERENCES "reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evento_turno" ADD CONSTRAINT "evento_turno_retoId_fkey" FOREIGN KEY ("retoId") REFERENCES "reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_turno" ADD CONSTRAINT "decision_turno_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "evento_turno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_simulacion" ADD CONSTRAINT "respuesta_simulacion_intentoId_fkey" FOREIGN KEY ("intentoId") REFERENCES "intento_reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_tomada" ADD CONSTRAINT "decision_tomada_intentoId_fkey" FOREIGN KEY ("intentoId") REFERENCES "intento_reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_tomada" ADD CONSTRAINT "decision_tomada_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "decision_turno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memorama" ADD CONSTRAINT "memorama_retoId_fkey" FOREIGN KEY ("retoId") REFERENCES "reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "par_memorama" ADD CONSTRAINT "par_memorama_retoId_fkey" FOREIGN KEY ("retoId") REFERENCES "reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carta_intento" ADD CONSTRAINT "carta_intento_intentoId_fkey" FOREIGN KEY ("intentoId") REFERENCES "intento_reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carta_intento" ADD CONSTRAINT "carta_intento_parId_fkey" FOREIGN KEY ("parId") REFERENCES "par_memorama"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_memorama" ADD CONSTRAINT "respuesta_memorama_intentoId_fkey" FOREIGN KEY ("intentoId") REFERENCES "intento_reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volteo_memorama" ADD CONSTRAINT "volteo_memorama_intentoId_fkey" FOREIGN KEY ("intentoId") REFERENCES "intento_reto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
