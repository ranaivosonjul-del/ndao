import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1798621263756 implements MigrationInterface {
    name = 'Init1798621263756'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."admins_role_enum" AS ENUM('SUPER_ADMIN', 'ADMIN')`);
        await queryRunner.query(`CREATE TABLE "admins" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "email" character varying(190) NOT NULL, "fullName" character varying(150) NOT NULL, "passwordHash" character varying(100) NOT NULL, "role" "public"."admins_role_enum" NOT NULL DEFAULT 'ADMIN', "isActive" boolean NOT NULL DEFAULT true, "tokenVersion" integer NOT NULL DEFAULT '0', "lastLoginAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_051db7d37d478a69a7432df1479" UNIQUE ("email"), CONSTRAINT "PK_e3b38270c97a854c48d2e80874e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "cities" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(120) NOT NULL, "region" character varying(120) NOT NULL, "lat" numeric(9,6) NOT NULL, "lng" numeric(9,6) NOT NULL, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_a0ae8d83b7d32359578c486e7f6" UNIQUE ("name"), CONSTRAINT "PK_4762ffb6e5d198cfec5606bc11e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."road_segments_roadcondition_enum" AS ENUM('BON', 'MOYEN', 'DEGRADE', 'PISTE')`);
        await queryRunner.query(`CREATE TABLE "road_segments" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fromCityId" integer NOT NULL, "toCityId" integer NOT NULL, "distanceKm" numeric(8,1) NOT NULL DEFAULT '0', "durationHours" numeric(8,1) NOT NULL DEFAULT '0', "roadCondition" "public"."road_segments_roadcondition_enum" NOT NULL DEFAULT 'BON', "roadName" character varying(60) NOT NULL DEFAULT '', "geometry" json, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_32eb82f0761f8c1b20aee0b9d5c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f3a497bf82be55d5b2b3c697e4" ON "road_segments" ("fromCityId", "toCityId") `);
        await queryRunner.query(`CREATE TABLE "drivers" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fullName" character varying(150) NOT NULL, "phone" character varying(30) NOT NULL, "languages" json NOT NULL, "yearsExperience" integer NOT NULL DEFAULT '0', "photoUrl" character varying(255), "isAvailable" boolean NOT NULL DEFAULT true, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_92ab3fb69e566d3eb0cae896047" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."vehicles_type_enum" AS ENUM('4X4', 'MINIBUS', 'BERLINE')`);
        await queryRunner.query(`CREATE TYPE "public"."vehicles_status_enum" AS ENUM('DISPONIBLE', 'MAINTENANCE')`);
        await queryRunner.query(`CREATE TABLE "vehicles" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "slug" character varying(170) NOT NULL, "name" character varying(150) NOT NULL, "type" "public"."vehicles_type_enum" NOT NULL, "descriptionFr" text NOT NULL, "descriptionEn" text NOT NULL, "photos" json NOT NULL, "passengerCapacity" integer NOT NULL, "luggageCapacity" integer NOT NULL DEFAULT '0', "airConditioning" boolean NOT NULL DEFAULT false, "roofRack" boolean NOT NULL DEFAULT false, "wifi" boolean NOT NULL DEFAULT false, "spareWheels" integer NOT NULL DEFAULT '1', "fuelIncluded" boolean NOT NULL DEFAULT false, "dailyRateEur" numeric(12,2) NOT NULL DEFAULT '0', "dailyRateMga" numeric(12,2) NOT NULL DEFAULT '0', "includedKmPerDay" integer NOT NULL DEFAULT '0', "extraKmRateEur" numeric(12,2) NOT NULL DEFAULT '0', "extraKmRateMga" numeric(12,2) NOT NULL DEFAULT '0', "allowedZones" json NOT NULL, "status" "public"."vehicles_status_enum" NOT NULL DEFAULT 'DISPONIBLE', "isActive" boolean NOT NULL DEFAULT true, "driverId" integer, CONSTRAINT "UQ_919490212957a3c9e8068dc9f0f" UNIQUE ("slug"), CONSTRAINT "PK_18d8646b59304dce4af3a9e35b6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."circuits_roadtype_enum" AS ENUM('BITUMEE', 'PISTE', 'MIXTE')`);
        await queryRunner.query(`CREATE TABLE "circuits" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "slug" character varying(170) NOT NULL, "nameFr" character varying(150) NOT NULL, "nameEn" character varying(150) NOT NULL, "descriptionFr" text NOT NULL, "descriptionEn" text NOT NULL, "durationDays" integer NOT NULL, "roadType" "public"."circuits_roadtype_enum" NOT NULL DEFAULT 'BITUMEE', "recommends4x4" boolean NOT NULL DEFAULT false, "photos" json NOT NULL, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_409aee1a46665ab16fc7eac8fef" UNIQUE ("slug"), CONSTRAINT "PK_8909faf3f3e7b1c1b002936b92d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."accommodations_type_enum" AS ENUM('HOTEL', 'LODGE', 'BUNGALOW')`);
        await queryRunner.query(`CREATE TYPE "public"."accommodations_status_enum" AS ENUM('DISPONIBLE', 'MAINTENANCE')`);
        await queryRunner.query(`CREATE TABLE "accommodations" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "slug" character varying(170) NOT NULL, "name" character varying(150) NOT NULL, "type" "public"."accommodations_type_enum" NOT NULL, "cityId" integer NOT NULL, "descriptionFr" text NOT NULL, "descriptionEn" text NOT NULL, "photos" json NOT NULL, "capacity" integer NOT NULL, "rooms" integer NOT NULL, "pricePerNightEur" numeric(12,2) NOT NULL DEFAULT '0', "pricePerNightMga" numeric(12,2) NOT NULL DEFAULT '0', "amenities" json NOT NULL, "circuitId" integer, "status" "public"."accommodations_status_enum" NOT NULL DEFAULT 'DISPONIBLE', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_76ee4565425824926d611964a1e" UNIQUE ("slug"), CONSTRAINT "PK_a422a200297f93cd5ac87d049e8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."circuit_stages_roadcondition_enum" AS ENUM('BON', 'MOYEN', 'DEGRADE', 'PISTE')`);
        await queryRunner.query(`CREATE TABLE "circuit_stages" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "circuitId" integer NOT NULL, "position" integer NOT NULL, "fromCityId" integer NOT NULL, "toCityId" integer NOT NULL, "distanceKm" numeric(8,1) NOT NULL DEFAULT '0', "durationHours" numeric(8,1) NOT NULL DEFAULT '0', "roadCondition" "public"."circuit_stages_roadcondition_enum" NOT NULL DEFAULT 'BON', "nights" integer NOT NULL DEFAULT '1', "accommodationId" integer, CONSTRAINT "PK_8185814bafdbd947c1d29246a4b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."service_options_category_enum" AS ENUM('GUIDE', 'TRANSFERT', 'CARBURANT', 'SIEGE_BEBE', 'EQUIPEMENT_VEHICULE', 'EQUIPEMENT_HEBERGEMENT', 'AUTRE')`);
        await queryRunner.query(`CREATE TYPE "public"."service_options_pricingunit_enum" AS ENUM('PAR_SEJOUR', 'PAR_JOUR', 'PAR_NUIT', 'PAR_PERSONNE', 'PAR_PERSONNE_PAR_JOUR')`);
        await queryRunner.query(`CREATE TABLE "service_options" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "nameFr" character varying(150) NOT NULL, "nameEn" character varying(150) NOT NULL, "category" "public"."service_options_category_enum" NOT NULL DEFAULT 'AUTRE', "pricingUnit" "public"."service_options_pricingunit_enum" NOT NULL DEFAULT 'PAR_SEJOUR', "priceEur" numeric(12,2) NOT NULL DEFAULT '0', "priceMga" numeric(12,2) NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_9b70f0ec158874012e053c3b3b7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."reservations_status_enum" AS ENUM('EN_ATTENTE_WHATSAPP', 'DEVIS_ENVOYE', 'ACOMPTE_RECU', 'CONFIRMEE', 'ANNULEE')`);
        await queryRunner.query(`CREATE TYPE "public"."reservations_source_enum" AS ENUM('SITE', 'ADMIN')`);
        await queryRunner.query(`CREATE TABLE "reservations" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reference" character varying(20) NOT NULL, "customerName" character varying(150) NOT NULL, "customerPhone" character varying(30) NOT NULL, "customerEmail" character varying(190), "locale" character varying(2) NOT NULL DEFAULT 'fr', "message" text, "adminNotes" text, "circuitId" integer, "vehicleId" integer, "accommodationId" integer, "departureCityId" integer, "destinationCityId" integer, "startDate" date NOT NULL, "endDate" date NOT NULL, "travelers" integer NOT NULL, "includeLodging" boolean NOT NULL DEFAULT true, "tripLabel" character varying(300) NOT NULL DEFAULT '', "vehicleName" character varying(150), "selectedOptions" json NOT NULL, "stays" json NOT NULL, "priceLines" json NOT NULL, "totalEur" numeric(12,2) NOT NULL DEFAULT '0', "totalMga" numeric(12,2) NOT NULL DEFAULT '0', "priceOverridden" boolean NOT NULL DEFAULT false, "status" "public"."reservations_status_enum" NOT NULL DEFAULT 'EN_ATTENTE_WHATSAPP', "source" "public"."reservations_source_enum" NOT NULL DEFAULT 'SITE', "confirmedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_12c605ea41137000c9c0aeca9ce" UNIQUE ("reference"), CONSTRAINT "PK_da95cef71b617ac35dc5bcda243" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_c42f5dcdd13d6e63ee44b4cb23" ON "reservations" ("status") `);
        await queryRunner.query(`CREATE TYPE "public"."availability_blocks_reason_enum" AS ENUM('RESERVATION', 'MANUEL', 'MAINTENANCE')`);
        await queryRunner.query(`CREATE TABLE "availability_blocks" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "vehicleId" integer, "accommodationId" integer, "reservationId" integer, "startDate" date NOT NULL, "endDate" date NOT NULL, "rooms" integer NOT NULL DEFAULT '1', "reason" "public"."availability_blocks_reason_enum" NOT NULL DEFAULT 'RESERVATION', "note" character varying(255) NOT NULL DEFAULT '', CONSTRAINT "PK_954296de8b743d25b9550b087e0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8a7fb5d0f49ad51e132042c759" ON "availability_blocks" ("accommodationId", "startDate", "endDate") `);
        await queryRunner.query(`CREATE INDEX "IDX_6b271187f7c0d0e46faf630774" ON "availability_blocks" ("vehicleId", "startDate", "endDate") `);
        await queryRunner.query(`ALTER TABLE "road_segments" ADD CONSTRAINT "FK_88fa4f094f78598cfb76a4f92b9" FOREIGN KEY ("fromCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "road_segments" ADD CONSTRAINT "FK_35019b04e6061f177a73b747f95" FOREIGN KEY ("toCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "vehicles" ADD CONSTRAINT "FK_28d7607488252336b22511e9e80" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "accommodations" ADD CONSTRAINT "FK_0d936cf170ed81b65f5c8852885" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "accommodations" ADD CONSTRAINT "FK_0712ca26909d456ee81ac54d07a" FOREIGN KEY ("circuitId") REFERENCES "circuits"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" ADD CONSTRAINT "FK_47261e80913d911631252a5860d" FOREIGN KEY ("circuitId") REFERENCES "circuits"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" ADD CONSTRAINT "FK_595702a2ab14b63662c5e920a0d" FOREIGN KEY ("fromCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" ADD CONSTRAINT "FK_96baccf18803b3adbb5d93291df" FOREIGN KEY ("toCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" ADD CONSTRAINT "FK_1a37157a3f385a3d4803a8316c7" FOREIGN KEY ("accommodationId") REFERENCES "accommodations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_3b7cd3d9be9640be4a0b2ad65f4" FOREIGN KEY ("circuitId") REFERENCES "circuits"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_6fb87e1394cb3af4f5745c37d7d" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_047bba0caa4591e1fea0462f128" FOREIGN KEY ("accommodationId") REFERENCES "accommodations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_a85876afef2003b36e0cd9b454e" FOREIGN KEY ("departureCityId") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_2a391e5965a2bbd27bc29eb8300" FOREIGN KEY ("destinationCityId") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "availability_blocks" ADD CONSTRAINT "FK_08eef439c437f65ef0ba6ed1776" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "availability_blocks" ADD CONSTRAINT "FK_a77ab7df40a84916484d3bef0dc" FOREIGN KEY ("accommodationId") REFERENCES "accommodations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "availability_blocks" ADD CONSTRAINT "FK_5bf40860f584ee47e9ab0a8a1bb" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "availability_blocks" DROP CONSTRAINT "FK_5bf40860f584ee47e9ab0a8a1bb"`);
        await queryRunner.query(`ALTER TABLE "availability_blocks" DROP CONSTRAINT "FK_a77ab7df40a84916484d3bef0dc"`);
        await queryRunner.query(`ALTER TABLE "availability_blocks" DROP CONSTRAINT "FK_08eef439c437f65ef0ba6ed1776"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_2a391e5965a2bbd27bc29eb8300"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_a85876afef2003b36e0cd9b454e"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_047bba0caa4591e1fea0462f128"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_6fb87e1394cb3af4f5745c37d7d"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_3b7cd3d9be9640be4a0b2ad65f4"`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" DROP CONSTRAINT "FK_1a37157a3f385a3d4803a8316c7"`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" DROP CONSTRAINT "FK_96baccf18803b3adbb5d93291df"`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" DROP CONSTRAINT "FK_595702a2ab14b63662c5e920a0d"`);
        await queryRunner.query(`ALTER TABLE "circuit_stages" DROP CONSTRAINT "FK_47261e80913d911631252a5860d"`);
        await queryRunner.query(`ALTER TABLE "accommodations" DROP CONSTRAINT "FK_0712ca26909d456ee81ac54d07a"`);
        await queryRunner.query(`ALTER TABLE "accommodations" DROP CONSTRAINT "FK_0d936cf170ed81b65f5c8852885"`);
        await queryRunner.query(`ALTER TABLE "vehicles" DROP CONSTRAINT "FK_28d7607488252336b22511e9e80"`);
        await queryRunner.query(`ALTER TABLE "road_segments" DROP CONSTRAINT "FK_35019b04e6061f177a73b747f95"`);
        await queryRunner.query(`ALTER TABLE "road_segments" DROP CONSTRAINT "FK_88fa4f094f78598cfb76a4f92b9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6b271187f7c0d0e46faf630774"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8a7fb5d0f49ad51e132042c759"`);
        await queryRunner.query(`DROP TABLE "availability_blocks"`);
        await queryRunner.query(`DROP TYPE "public"."availability_blocks_reason_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c42f5dcdd13d6e63ee44b4cb23"`);
        await queryRunner.query(`DROP TABLE "reservations"`);
        await queryRunner.query(`DROP TYPE "public"."reservations_source_enum"`);
        await queryRunner.query(`DROP TYPE "public"."reservations_status_enum"`);
        await queryRunner.query(`DROP TABLE "service_options"`);
        await queryRunner.query(`DROP TYPE "public"."service_options_pricingunit_enum"`);
        await queryRunner.query(`DROP TYPE "public"."service_options_category_enum"`);
        await queryRunner.query(`DROP TABLE "circuit_stages"`);
        await queryRunner.query(`DROP TYPE "public"."circuit_stages_roadcondition_enum"`);
        await queryRunner.query(`DROP TABLE "accommodations"`);
        await queryRunner.query(`DROP TYPE "public"."accommodations_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."accommodations_type_enum"`);
        await queryRunner.query(`DROP TABLE "circuits"`);
        await queryRunner.query(`DROP TYPE "public"."circuits_roadtype_enum"`);
        await queryRunner.query(`DROP TABLE "vehicles"`);
        await queryRunner.query(`DROP TYPE "public"."vehicles_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."vehicles_type_enum"`);
        await queryRunner.query(`DROP TABLE "drivers"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f3a497bf82be55d5b2b3c697e4"`);
        await queryRunner.query(`DROP TABLE "road_segments"`);
        await queryRunner.query(`DROP TYPE "public"."road_segments_roadcondition_enum"`);
        await queryRunner.query(`DROP TABLE "cities"`);
        await queryRunner.query(`DROP TABLE "admins"`);
        await queryRunner.query(`DROP TYPE "public"."admins_role_enum"`);
    }

}
