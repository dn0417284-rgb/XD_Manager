import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { CodCollection } from './entities/cod-collection.entity';
// COD uses the common collection ledger; it does not duplicate money in a second table.
@Injectable()
export class CodRepository {
  byReference(m: EntityManager, reference: string) { return m.findOneBy(CodCollection, { transactionId: `COD:${reference}` }); }
  save(m: EntityManager, value: CodCollection) { return m.save(CodCollection, value); }
}
