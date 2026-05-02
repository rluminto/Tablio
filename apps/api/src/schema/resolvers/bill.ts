/**
 * Barrel module that composes all bill-related resolvers from focused files.
 */
import { billQueries } from "./bill-queries.js";
import { billMutations } from "./bill-mutations.js";
import { itemMutations } from "./item-mutations.js";
import { receiptMutations } from "./receipt-mutations.js";
import { presenceMutations } from "./presence-mutations.js";
import { billFieldResolvers } from "./bill-fields.js";

export const billResolvers = {
  Query: {
    ...billQueries,
  },
  Mutation: {
    ...billMutations,
    ...itemMutations,
    ...receiptMutations,
    ...presenceMutations,
  },
  ...billFieldResolvers,
};

