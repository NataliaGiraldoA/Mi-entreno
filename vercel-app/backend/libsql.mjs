export function remoteDatabaseConfig(env) {
  const url = URL.parse(env.TURSO_DATABASE_URL || "");
  const authToken = env.TURSO_AUTH_TOKEN?.trim();
  if (!url || !["libsql:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password || !authToken) {
    throw new Error("Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN para la base de datos remota.");
  }
  return { url: url.toString(), authToken };
}

export function adaptDatabase(client) {
  function statement(sql, args = []) {
    const query = { sql, args };
    const execute = () => client.execute(query);
    return {
      query,
      bind: (...values) => statement(sql, values),
      first: async () => (await execute()).rows[0] ?? null,
      all: async () => ({ results: (await execute()).rows }),
      run: async () => ({ meta: { changes: (await execute()).rowsAffected } })
    };
  }
  return {
    prepare: statement,
    batch: async statements => (await client.batch(statements.map(item => item.query), "write"))
      .map(result => ({ results: result.rows, meta: { changes: result.rowsAffected } }))
  };
}
