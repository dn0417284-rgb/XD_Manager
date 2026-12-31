import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class MomoRefunds1795700000000 implements MigrationInterface {
  name = "MomoRefunds1795700000000";

  async up(runner: QueryRunner): Promise<void> {
    if (await runner.hasTable("momo_refunds")) return;
    await runner.createTable(new Table({
      name: "momo_refunds",
      columns: [
        { name: "id", type: "varchar", length: "36", isPrimary: true },
        { name: "orderId", type: "varchar", length: "200" },
        { name: "paymentId", type: "varchar", length: "36" },
        { name: "collectionId", type: "varchar", length: "36" },
        { name: "refundOrderId", type: "varchar", length: "50", isUnique: true },
        { name: "requestId", type: "varchar", length: "50", isUnique: true },
        { name: "originalTransId", type: "varchar", length: "32" },
        { name: "refundTransId", type: "varchar", length: "32", isNullable: true },
        { name: "amount", type: "int" },
        { name: "description", type: "varchar", length: "500" },
        { name: "status", type: "varchar", length: "24" },
        { name: "resultCode", type: "int", isNullable: true },
        { name: "message", type: "varchar", length: "500", isNullable: true },
        { name: "createdAt", type: "varchar", length: "24" },
        { name: "updatedAt", type: "varchar", length: "24" },
      ],
      indices: [{ name: "idx_momo_refunds_payment", columnNames: ["paymentId"] }],
      foreignKeys: [
        { name: "fk_momo_refunds_payment", columnNames: ["paymentId"], referencedTableName: "payments", referencedColumnNames: ["id"], onDelete: "RESTRICT" },
        { name: "fk_momo_refunds_collection", columnNames: ["collectionId"], referencedTableName: "collections", referencedColumnNames: ["id"], onDelete: "RESTRICT" },
      ],
    }));
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.dropTable("momo_refunds", true, true);
  }
}
