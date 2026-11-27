import { sql, type Kysely, type RawBuilder } from 'kysely';

/**
 * Declarative helpers layered on top of Kysely's `db.schema`.
 *
 * The route modules describe their tables as column descriptors
 * (`db.schema.createTableColumn('id', 'varchar(255)', (c) => c.primaryKey())`) and the
 * bootstrap functions replay that description as `create table if not exists` /
 * `create index if not exists` statements.
 */

const DATA_TYPE_PATTERN = /^[a-z][a-z0-9_ ]*(\(\d+(,\s*\d+)?\))?$/;
const REFERENTIAL_ACTION_PATTERN = /^(cascade|restrict|no action|set null|set default)$/;

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function assertDataType(dataType: string): string {
  const normalized = dataType.replace(/\s+/g, ' ').trim();
  if (!DATA_TYPE_PATTERN.test(normalized)) {
    throw new Error(`Unsupported column data type: ${dataType}`);
  }
  return normalized;
}

function referentialAction(action: string): string {
  const normalized = action.toLowerCase().trim();
  if (!REFERENTIAL_ACTION_PATTERN.test(normalized)) {
    throw new Error(`Unsupported referential action: ${action}`);
  }
  return normalized;
}

function isOperationNodeSource(value: unknown): value is { toOperationNode(): unknown } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { toOperationNode?: unknown }).toOperationNode === 'function'
  );
}

export interface ColumnConfigurator {
  notNull(): ColumnConfigurator;
  primaryKey(): ColumnConfigurator;
  unique(): ColumnConfigurator;
  default(value: unknown): ColumnConfigurator;
  /** Adds `references <table>(<column>)`; chain `onDelete`/`onUpdate` for actions. */
  references(reference: string): ReferenceConfigurator;
}

export interface ReferenceConfigurator {
  onDelete(action: string): ColumnConfigurator;
  onUpdate(action: string): ColumnConfigurator;
}

export interface ColumnDefinition {
  readonly name: string;
  /** Serialises this column as `"<name>" <type> <clauses>` for a create-table statement. */
  toSql(): RawBuilder<unknown>;
}

class ColumnBuilder implements ColumnConfigurator, ColumnDefinition {
  readonly name: string;
  readonly clauses: RawBuilder<unknown>[] = [];
  readonly #dataType: string;

  constructor(name: string, dataType: string) {
    this.name = name;
    this.#dataType = assertDataType(dataType);
  }

  notNull(): this {
    this.clauses.push(sql`not null`);
    return this;
  }

  primaryKey(): this {
    this.clauses.push(sql`primary key`);
    return this;
  }

  unique(): this {
    this.clauses.push(sql`unique`);
    return this;
  }

  default(value: unknown): this {
    this.clauses.push(
      isOperationNodeSource(value) ? sql`default ${value}` : sql`default ${sql.lit(value)}`,
    );
    return this;
  }

  references(reference: string): ReferenceConfigurator {
    const [table, column] = reference.split('.');
    if (!table || !column) {
      throw new Error(`references() expects "table.column", received: ${reference}`);
    }
    this.clauses.push(sql`references ${sql.raw(quoteIdentifier(table))} (${sql.raw(quoteIdentifier(column))})`);
    return {
      onDelete: (action: string) => {
        this.clauses.push(sql`on delete ${sql.raw(referentialAction(action))}`);
        return this;
      },
      onUpdate: (action: string) => {
        this.clauses.push(sql`on update ${sql.raw(referentialAction(action))}`);
        return this;
      },
    };
  }

  toSql(): RawBuilder<unknown> {
    const head = sql`${sql.raw(quoteIdentifier(this.name))} ${sql.raw(this.#dataType)}`;
    if (this.clauses.length === 0) return head;
    return sql`${head} ${sql.join(this.clauses, sql` `)}`;
  }
}

export interface Executable {
  execute(): Promise<void>;
}

export interface TableDefinitionBuilder {
  columns(columns: readonly ColumnDefinition[]): Executable;
}

export interface IndexColumnsBuilder {
  columns(columns: readonly string[]): UniqueCapableExecutable;
}

export interface UniqueCapableExecutable extends Executable {
  /** Marks the index unique before executing. */
  unique(): Executable;
}

export interface IndexDefinitionBuilder {
  on(table: string): IndexColumnsBuilder;
}

export interface SchemaHelpers {
  createTableColumn(
    name: string,
    dataType: string,
    configure?: (column: ColumnConfigurator) => ColumnConfigurator,
  ): ColumnDefinition;
  createTableIfNotExists(table: string): TableDefinitionBuilder;
  createIndexIfNotExists(name: string): IndexDefinitionBuilder;
}

export function createSchemaHelpers<Schema>(db: Kysely<Schema>): SchemaHelpers {
  return {
    createTableColumn(name, dataType, configure) {
      const column = new ColumnBuilder(name, dataType);
      if (configure) configure(column);
      return column;
    },

    createTableIfNotExists(table) {
      return {
        columns(columns) {
          return {
            async execute() {
              if (columns.length === 0) {
                throw new Error(`Table ${table} must declare at least one column`);
              }
              const statement = sql`create table if not exists ${sql.raw(quoteIdentifier(table))} (${sql.join(
                columns.map((column) => column.toSql()),
                sql`, `,
              )})`;
              await statement.execute(db);
            },
          };
        },
      };
    },

    createIndexIfNotExists(name) {
      return {
        on(table) {
          return {
            columns(columns) {
              const execute = async (unique: boolean): Promise<void> => {
                if (columns.length === 0) {
                  throw new Error(`Index ${name} must reference at least one column`);
                }
                const uniqueClause = unique ? sql`unique ` : sql``;
                const statement = sql`create ${uniqueClause}index if not exists ${sql.raw(quoteIdentifier(name))} on ${sql.raw(
                  quoteIdentifier(table),
                )} (${sql.join(columns.map((column) => sql`${sql.raw(quoteIdentifier(column))}`), sql`, `)})`;
                await statement.execute(db);
              };

              return {
                unique() {
                  return { execute: () => execute(true) };
                },
                execute: () => execute(false),
              };
            },
          };
        },
      };
    },
  };
}
