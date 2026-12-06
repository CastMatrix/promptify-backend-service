declare module 'pg' {
  export class Client {
    constructor(config?: { connectionString?: string; connectionTimeoutMillis?: number });
    connect(): Promise<void>;
    query(sql: string): Promise<unknown>;
    end(): Promise<void>;
  }
}

declare module 'embedded-postgres' {
  class EmbeddedPostgres {
    constructor(options?: Record<string, unknown>);
    initialise(): Promise<void>;
    start(): Promise<void>;
    createDatabase(name: string): Promise<void>;
  }
  export default EmbeddedPostgres;
}
