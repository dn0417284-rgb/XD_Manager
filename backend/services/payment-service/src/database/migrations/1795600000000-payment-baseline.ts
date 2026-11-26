import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

export class PaymentBaseline1795600000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const tables = [
  {
    "name": "payments",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "orderId",
        "type": "varchar",
        "length": "200",
        "isUnique": true
      },
      {
        "name": "customerId",
        "type": "varchar",
        "length": "200"
      },
      {
        "name": "amount",
        "type": "int"
      },
      {
        "name": "method",
        "type": "varchar",
        "length": "16"
      },
      {
        "name": "status",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "expiresAt",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "createdAt",
        "type": "varchar",
        "length": "24"
      }
    ]
  },
  {
    "name": "payment_attempts",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "paymentId",
        "type": "varchar",
        "length": "36"
      },
      {
        "name": "requestId",
        "type": "varchar",
        "length": "64",
        "isUnique": true
      },
      {
        "name": "status",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "createdAt",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "payUrl",
        "type": "text",
        "isNullable": true
      },
      {
        "name": "lastQueriedAt",
        "type": "varchar",
        "length": "24",
        "isNullable": true
      }
    ]
  },
  {
    "name": "collections",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "paymentId",
        "type": "varchar",
        "length": "36"
      },
      {
        "name": "attemptId",
        "type": "varchar",
        "length": "36",
        "isNullable": true
      },
      {
        "name": "transactionId",
        "type": "varchar",
        "length": "256",
        "isUnique": true
      },
      {
        "name": "amount",
        "type": "int"
      },
      {
        "name": "disposition",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "createdAt",
        "type": "varchar",
        "length": "24"
      }
    ]
  },
  {
    "name": "refund_accounts",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "customerId",
        "type": "varchar",
        "length": "200"
      },
      {
        "name": "bank",
        "type": "varchar",
        "length": "100"
      },
      {
        "name": "accountNumber",
        "type": "varchar",
        "length": "34"
      },
      {
        "name": "accountName",
        "type": "varchar",
        "length": "100"
      }
    ]
  },
  {
    "name": "refunds",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "collectionId",
        "type": "varchar",
        "length": "36"
      },
      {
        "name": "paymentId",
        "type": "varchar",
        "length": "36"
      },
      {
        "name": "caseId",
        "type": "varchar",
        "length": "200",
        "isUnique": true
      },
      {
        "name": "amount",
        "type": "int"
      },
      {
        "name": "reason",
        "type": "varchar",
        "length": "500"
      },
      {
        "name": "bankAccount",
        "type": "text"
      },
      {
        "name": "status",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "createdAt",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "approvedBy",
        "type": "varchar",
        "length": "200",
        "isNullable": true
      },
      {
        "name": "decisionReason",
        "type": "varchar",
        "length": "500",
        "isNullable": true
      },
      {
        "name": "transferRef",
        "type": "varchar",
        "length": "100",
        "isNullable": true
      },
      {
        "name": "simulated",
        "type": "boolean"
      }
    ]
  },
  {
    "name": "cod_settlements",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "collectionId",
        "type": "varchar",
        "length": "36",
        "isUnique": true
      },
      {
        "name": "reference",
        "type": "varchar",
        "length": "200",
        "isUnique": true
      },
      {
        "name": "grossAmount",
        "type": "int"
      },
      {
        "name": "fee",
        "type": "int"
      },
      {
        "name": "netAmount",
        "type": "int"
      },
      {
        "name": "createdAt",
        "type": "varchar",
        "length": "24"
      }
    ]
  },
  {
    "name": "payment_events",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "type",
        "type": "varchar",
        "length": "100"
      },
      {
        "name": "aggregateId",
        "type": "varchar",
        "length": "36"
      },
      {
        "name": "occurredAt",
        "type": "varchar",
        "length": "24"
      },
      {
        "name": "payload",
        "type": "text"
      },
      {
        "name": "deliveredAt",
        "type": "varchar",
        "length": "24",
        "isNullable": true
      }
    ]
  },
  {
    "name": "payment_audit",
    "columns": [
      {
        "name": "id",
        "type": "varchar",
        "length": "36",
        "isPrimary": true
      },
      {
        "name": "actorId",
        "type": "varchar",
        "length": "200"
      },
      {
        "name": "action",
        "type": "varchar",
        "length": "100"
      },
      {
        "name": "entityId",
        "type": "varchar",
        "length": "36"
      },
      {
        "name": "at",
        "type": "varchar",
        "length": "24"
      }
    ]
  }
];
    for (const definition of tables) await runner.createTable(new Table(definition));
    const references = [
      ['payment_attempts','paymentId','payments'], ['collections','paymentId','payments'],
      ['collections','attemptId','payment_attempts'], ['refunds','collectionId','collections'],
      ['refunds','paymentId','payments'], ['cod_settlements','collectionId','collections'],
    ];
    for (const [table,column,parent] of references) await runner.createForeignKey(table, new TableForeignKey({
      name: 'fk_' + table + '_' + column, columnNames: [column], referencedTableName: parent, referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await runner.createTable(new Table({ name: 'payment_write_lock', columns: [
      { name: 'id', type: 'int', isPrimary: true }, { name: 'version', type: 'int', default: 0 },
    ] }));
    await runner.query('INSERT INTO payment_write_lock (id, version) VALUES (1, 0)');
  }
  async down(runner: QueryRunner): Promise<void> {
    for (const table of ['payment_write_lock','cod_settlements','refunds','refund_accounts','collections','payment_attempts','payment_events','payment_audit','payments'])
      await runner.dropTable(table, true, true);
  }
}

