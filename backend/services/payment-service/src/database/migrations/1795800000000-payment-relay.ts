import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class PaymentRelay1795800000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.createTable(new Table({
      name: "payment_relay",
      columns: [
        { name: "id", type: "int", isPrimary: true },
        { name: "proxyUrl", type: "text" },
        { name: "active", type: "int" },
        { name: "registeredAt", type: "varchar", length: "24", isNullable: true },
      ],
    }), true);
  }

  async down(runner: QueryRunner) {
    await runner.dropTable("payment_relay", true);
  }
}
