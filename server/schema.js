// The part of the platform's `sdk/db` that tgcloud/schema.js uses.

const literal = (value) =>
    typeof value === "object"
        ? value.sql
        : typeof value === "string"
          ? `'${value.replaceAll("'", "''")}'`
          : String(value);

export const sql = (strings) => ({ sql: strings.join("") });

const column = (type) => (name) => {
    const parts = [name, type];
    const add = (...more) => {
        parts.push(...more);
        return self;
    };
    const self = {
        name,
        primaryKey: () => add("PRIMARY KEY"),
        notNull: () => add("NOT NULL"),
        default: (value) => add("DEFAULT", literal(value)),
        ddl: () => parts.join(" "),
    };
    return self;
};
export const integer = column("INTEGER");
export const text = column("TEXT");

export const primaryKey = ({ columns }) => ({
    constraint: `PRIMARY KEY (${columns.map((c) => c.name).join(", ")})`,
});

export const index = (name) => ({
    on(...columns) {
        const made = {
            index: (table) =>
                `CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${columns.map((c) => c.name).join(", ")})`,
            where: ({ sql }) => ({
                index: (table) => `${made.index(table)} WHERE ${sql}`,
            }),
        };
        return made;
    },
});

export function table(name, columns, extras = () => ({})) {
    const more = Object.values(extras(columns));
    const options = [];
    const add = (option) => {
        options.push(option);
        return self;
    };
    const self = {
        name,
        withoutRowid: () => add("WITHOUT ROWID"),
        ddl: () => [
            `CREATE TABLE IF NOT EXISTS ${name} (${[
                ...Object.values(columns).map((c) => c.ddl()),
                ...more.flatMap((m) => m.constraint ?? []),
            ].join(", ")}) ${options.join(", ")}`,
            ...more.flatMap((m) => m.index?.(name) ?? []),
        ],
    };
    return self;
}
