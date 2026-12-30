import { MigrationInterface, QueryRunner } from "typeorm";

/** Modèle de conditions : à relire et adapter dans Administration → Paramètres. */
const TERMS_FR = [
  '1. Réservation. Votre demande est enregistrée dès son envoi. Les dates (véhicule, hébergement) ne sont réservées pour vous qu’à réception de l’acompte.',
  '2. Paiement. L’acompte (30 % du montant du devis) se règle par MVola au numéro indiqué dans le devis, en précisant la référence de réservation. Le solde se règle au plus tard le jour du départ.',
  '3. Annulation par le client. Plus de 15 jours avant le départ : l’acompte est remboursé. Entre 15 et 7 jours : l’acompte est conservé. Moins de 7 jours : la totalité du montant reste due.',
  '4. Annulation par Ndao Voyage. Si nous ne pouvons pas assurer le voyage (véhicule indisponible, sécurité, météo), vous êtes remboursé de toutes les sommes versées ou nous vous proposons une autre date.',
  '5. Itinéraire. L’état des routes et la météo, surtout en saison des pluies, peuvent obliger le chauffeur à adapter l’itinéraire pour votre sécurité.',
  '6. Prix. Le prix est celui du devis accepté. Toute option ou prestation ajoutée ensuite fait l’objet d’un nouveau devis.',
  '7. Voyageurs. Chaque voyageur suit les consignes du chauffeur. Une assurance voyage est recommandée.',
  '8. Données personnelles. Vos coordonnées servent uniquement à gérer votre réservation et ne sont jamais revendues.',
].join('\n\n');

const TERMS_EN = [
  '1. Booking. Your request is recorded as soon as you send it. The dates (vehicle, accommodation) are only held for you once the deposit has been received.',
  '2. Payment. The deposit (30% of the quote) is paid by MVola to the number given in the quote, quoting your booking reference. The balance is due no later than the day of departure.',
  '3. Cancellation by the customer. More than 15 days before departure: the deposit is refunded. Between 15 and 7 days: the deposit is kept. Less than 7 days: the full amount remains due.',
  '4. Cancellation by Ndao Voyage. If we cannot run the trip (vehicle unavailable, safety, weather), you are refunded everything paid or offered another date.',
  '5. Itinerary. Road conditions and weather, especially in the rainy season, may require the driver to adapt the route for your safety.',
  '6. Price. The price is the one in the accepted quote. Any option or service added afterwards is subject to a new quote.',
  '7. Travellers. Every traveller follows the driver’s instructions. Travel insurance is recommended.',
  '8. Personal data. Your details are used only to manage your booking and are never sold.',
].join('\n\n');

export class PaymentsDriverReviews1798640544459 implements MigrationInterface {
    name = 'PaymentsDriverReviews1798640544459'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "site_settings" ("id" SERIAL NOT NULL, "mvolaNumber" character varying(40) NOT NULL DEFAULT '', "mvolaName" character varying(150) NOT NULL DEFAULT '', "depositPercent" integer NOT NULL DEFAULT '30', "termsFr" text NOT NULL DEFAULT '', "termsEn" text NOT NULL DEFAULT '', "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e4290e8371a166d7e066d131f6e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "reviews" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reservationId" integer NOT NULL, "rating" integer NOT NULL, "comment" text NOT NULL, "displayName" character varying(80) NOT NULL, "tripLabel" character varying(300) NOT NULL DEFAULT '', "locale" character varying(2) NOT NULL DEFAULT 'fr', "isPublished" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_6067e9120f35fc449acc410ec1" ON "reviews" ("reservationId") `);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "quoteSentAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "depositEur" numeric(12,2) NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "depositMga" numeric(12,2) NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "payments" json NOT NULL DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "driverId" integer`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD "termsAcceptedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_01358135349eebc2111cbebb990" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_6067e9120f35fc449acc410ec1a" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        // Les réservations existantes reprennent le chauffeur de leur véhicule.
        await queryRunner.query(`UPDATE "reservations" r SET "driverId" = v."driverId" FROM "vehicles" v WHERE r."vehicleId" = v.id`);
        await queryRunner.query(`INSERT INTO "site_settings" ("id", "depositPercent", "termsFr", "termsEn") VALUES (1, 30, $1, $2)`, [TERMS_FR, TERMS_EN]);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "FK_6067e9120f35fc449acc410ec1a"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_01358135349eebc2111cbebb990"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "termsAcceptedAt"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "driverId"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "payments"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "depositMga"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "depositEur"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP COLUMN "quoteSentAt"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6067e9120f35fc449acc410ec1"`);
        await queryRunner.query(`DROP TABLE "reviews"`);
        await queryRunner.query(`DROP TABLE "site_settings"`);
    }

}
