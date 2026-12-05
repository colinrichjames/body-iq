/**
 * A small in-memory stand-in for the Supabase query builder, enough for the coach flow tests: select, insert, update,
 * delete and upsert with the common filters. It is not Postgres. It exists so the real server code can run end to end
 * in a test without a network.
 */
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

const get = (r: Row, path: string): unknown => {
  const [col, ...rest] = path.split("->>");
  return rest.length ? (r[col] as Row | undefined)?.[rest[0]] : r[col];
};

let seq = 0;
export class FakeDb {
  tables: Record<string, Row[]> = {};
  constructor(public userId = "user-1") {}
  rows(t: string) {
    return (this.tables[t] ??= []);
  }
  seed(t: string, rows: Row[]) {
    for (const r of rows) this.rows(t).push({ id: `${t}-${++seq}`, user_id: this.userId, created_at: new Date(Date.now() + seq).toISOString(), ...r });
  }
  from(t: string) {
    return new Query(this, t);
  }
}

class Query implements PromiseLike<{ data: unknown; error: null | { message: string } }> {
  private filters: Filter[] = [];
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: Row | Row[] = [];
  private conflict: string[] = [];
  private ord: { col: string; asc: boolean } | null = null;
  private lim = Infinity;
  private mode: "many" | "one" | "maybe" = "many";
  private wantRows = false;
  constructor(
    private db: FakeDb,
    private t: string,
  ) {}
  select() {
    if (this.op !== "select") this.wantRows = true;
    return this;
  }
  returns() {
    return this;
  }
  insert(p: Row | Row[]) {
    this.op = "insert";
    this.payload = p;
    return this;
  }
  update(p: Row) {
    this.op = "update";
    this.payload = p;
    return this;
  }
  upsert(p: Row | Row[], o?: { onConflict?: string }) {
    this.op = "upsert";
    this.payload = p;
    this.conflict = (o?.onConflict ?? "id").split(",");
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(c: string, v: unknown) {
    this.filters.push((r) => get(r, c) === v);
    return this;
  }
  neq(c: string, v: unknown) {
    this.filters.push((r) => get(r, c) !== v);
    return this;
  }
  gt(c: string, v: unknown) {
    this.filters.push((r) => (get(r, c) as string) > (v as string));
    return this;
  }
  gte(c: string, v: unknown) {
    this.filters.push((r) => (get(r, c) as string) >= (v as string));
    return this;
  }
  lt(c: string, v: unknown) {
    this.filters.push((r) => (get(r, c) as string) < (v as string));
    return this;
  }
  lte(c: string, v: unknown) {
    this.filters.push((r) => (get(r, c) as string) <= (v as string));
    return this;
  }
  in(c: string, v: unknown[]) {
    this.filters.push((r) => v.includes(get(r, c)));
    return this;
  }
  is(c: string, v: unknown) {
    this.filters.push((r) => (get(r, c) ?? null) === v);
    return this;
  }
  not(c: string, _op: string, v: unknown) {
    this.filters.push((r) => (get(r, c) ?? null) !== v);
    return this;
  }
  ilike(c: string, pat: string) {
    const needle = pat.replace(/%/g, "").toLowerCase();
    this.filters.push((r) =>
      String(get(r, c) ?? "")
        .toLowerCase()
        .includes(needle),
    );
    return this;
  }
  or() {
    return this;
  }
  order(col: string, o?: { ascending?: boolean }) {
    this.ord = { col, asc: o?.ascending !== false };
    return this;
  }
  limit(n: number) {
    this.lim = n;
    return this;
  }
  maybeSingle<T = unknown>() {
    this.mode = "maybe";
    return this as unknown as PromiseLike<{ data: T | null; error: null }>;
  }
  single<T = unknown>() {
    this.mode = "one";
    return this as unknown as PromiseLike<{ data: T; error: null | { message: string } }>;
  }

  private run(): { data: unknown; error: null | { message: string } } {
    const all = this.db.rows(this.t);
    const match = (r: Row) => this.filters.every((f) => f(r));
    let out: Row[] = [];
    if (this.op === "insert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      for (const p of list) {
        const row = { id: `${this.t}-${++seq}`, created_at: new Date(Date.now() + seq).toISOString(), ...p };
        all.push(row);
        out.push(row);
      }
    } else if (this.op === "update") {
      for (const r of all)
        if (match(r)) {
          Object.assign(r, this.payload);
          out.push(r);
        }
    } else if (this.op === "delete") {
      for (let i = all.length - 1; i >= 0; i--) if (match(all[i])) out.push(...all.splice(i, 1));
    } else if (this.op === "upsert") {
      for (const p of Array.isArray(this.payload) ? this.payload : [this.payload]) {
        const hit = all.find((r) => this.conflict.every((c) => r[c] === p[c]));
        if (hit) Object.assign(hit, p);
        else all.push({ id: `${this.t}-${++seq}`, created_at: new Date(Date.now() + seq).toISOString(), ...p });
      }
    } else {
      out = all.filter(match);
      if (this.ord) {
        const { col, asc } = this.ord;
        out = [...out].sort((a, b) => ((a[col] as string) < (b[col] as string) ? -1 : (a[col] as string) > (b[col] as string) ? 1 : 0) * (asc ? 1 : -1));
      }
      out = out.slice(0, this.lim);
    }
    if (this.mode === "one") return out[0] ? { data: out[0], error: null } : { data: null, error: { message: "no rows" } };
    if (this.mode === "maybe") return { data: out[0] ?? null, error: null };
    return { data: this.op === "select" || this.wantRows ? out : null, error: null };
  }
  then<R1, R2>(ok?: ((v: { data: unknown; error: null | { message: string } }) => R1 | PromiseLike<R1>) | null, bad?: ((e: unknown) => R2 | PromiseLike<R2>) | null) {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, bad);
  }
}
