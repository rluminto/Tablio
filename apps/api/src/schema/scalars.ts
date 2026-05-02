import { GraphQLScalarType, Kind } from "graphql";

export const DateTimeScalar = new GraphQLScalarType({
  name: "DateTime",
  description: "ISO 8601 date-time string",

  serialize(value: unknown): string {
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof value === "string") {
      // Validate it parses as a date
      const d = new Date(value);
      if (isNaN(d.getTime())) {
        throw new TypeError(`DateTime cannot serialize invalid date string: ${value}`);
      }
      return d.toISOString();
    }
    throw new TypeError(`DateTime cannot serialize non-date value: ${value}`);
  },

  parseValue(value: unknown): Date {
    if (typeof value === "string") {
      const d = new Date(value);
      if (isNaN(d.getTime())) {
        throw new TypeError(`DateTime cannot parse invalid date string: ${value}`);
      }
      return d;
    }
    if (value instanceof Date) {
      return value;
    }
    throw new TypeError(`DateTime cannot parse non-string value: ${value}`);
  },

  parseLiteral(ast): Date {
    if (ast.kind === Kind.STRING) {
      const d = new Date(ast.value);
      if (isNaN(d.getTime())) {
        throw new TypeError(`DateTime cannot parse invalid date literal: ${ast.value}`);
      }
      return d;
    }
    throw new TypeError(`DateTime can only parse string literals`);
  },
});
