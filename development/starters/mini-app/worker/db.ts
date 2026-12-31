/* Часть интерфейса Cloudflare D1, которой хватает серверу. */
export interface Stmt {
  bind(...values: (string | number | null)[]): Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Db { prepare(sql: string): Stmt; batch(list: Stmt[]): Promise<unknown> }
