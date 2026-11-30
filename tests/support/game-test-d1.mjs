import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';

export function createTestD1() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  const migrations = new URL('../../drizzle/',import.meta.url);
  const files = readdirSync(migrations).filter(file=>file.endsWith('.sql')).sort();
  if (!files.length) throw Error('No game model migrations to test');
  for (const file of files) raw.exec(readFileSync(new URL(file,migrations),'utf8'));

  function prepare(sql,values=[]) {
    const statement = raw.prepare(sql);
    function execute() {
      if (statement.columns().length) {
        const rows = statement.all(...values).map(row=>({...row}));
        return {success:true,results:rows,meta:{changes:0}};
      }
      const result = statement.run(...values);
      return {success:true,results:[],meta:{changes:Number(result.changes)}};
    }
    return {
      bind(...parameters) {return prepare(sql,parameters);},
      async first(column) {
        const row = statement.get(...values);
        if (!row) return null;
        return column === undefined ? {...row} : row[column];
      },
      async all() {return execute();},
      async run() {return execute();},
      execute,
    };
  }

  return {
    raw,prepare,
    async batch(statements) {
      raw.exec('BEGIN');
      try {
        const results = statements.map(statement=>statement.execute());
        raw.exec('COMMIT');
        return results;
      } catch(error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
