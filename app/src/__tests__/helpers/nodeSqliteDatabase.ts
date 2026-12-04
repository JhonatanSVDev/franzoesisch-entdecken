/**
 * Test double for expo-sqlite backed by Node's built-in SQLite (node:sqlite), so the real SQL of the
 * migrations and repositories runs in the tests. Only the methods the app uses are implemented.
 */
import { DatabaseSync } from 'node:sqlite';

type SqlParameter = string | number | null;

export interface TestDatabase {
  execAsync(sqlText: string): Promise<void>;
  runAsync(sqlText: string, sqlParameters?: SqlParameter[]): Promise<{ changes: number }>;
  getFirstAsync<Row>(sqlText: string, sqlParameters?: SqlParameter[]): Promise<Row | null>;
  getAllAsync<Row>(sqlText: string, sqlParameters?: SqlParameter[]): Promise<Row[]>;
  withExclusiveTransactionAsync(transactionTask: (transaction: TestDatabase) => Promise<void>): Promise<void>;
}

export function createNodeSqliteDatabase(): TestDatabase {
  const nodeDatabase = new DatabaseSync(':memory:');
  const testDatabase: TestDatabase = {
    async execAsync(sqlText) {
      nodeDatabase.exec(sqlText);
    },
    async runAsync(sqlText, sqlParameters = []) {
      const runResult = nodeDatabase.prepare(sqlText).run(...sqlParameters);
      return { changes: Number(runResult.changes) };
    },
    async getFirstAsync<Row>(sqlText: string, sqlParameters: SqlParameter[] = []) {
      return (nodeDatabase.prepare(sqlText).get(...sqlParameters) as Row | undefined) ?? null;
    },
    async getAllAsync<Row>(sqlText: string, sqlParameters: SqlParameter[] = []) {
      return nodeDatabase.prepare(sqlText).all(...sqlParameters) as Row[];
    },
    async withExclusiveTransactionAsync(transactionTask) {
      nodeDatabase.exec('BEGIN EXCLUSIVE');
      try {
        await transactionTask(testDatabase);
        nodeDatabase.exec('COMMIT');
      } catch (transactionError) {
        nodeDatabase.exec('ROLLBACK');
        throw transactionError;
      }
    },
  };
  return testDatabase;
}
