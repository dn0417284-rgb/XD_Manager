// COD and MoMo share one collection ledger. This is the same TypeORM entity,
// not a second table that could diverge from the financial records.
export { Collection as CodCollection } from '../../payments/entities/collection.entity';
