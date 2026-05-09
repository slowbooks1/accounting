// Reusable list query helpers for joining entity names
// These are used by service list() methods to include human-readable names

export type EntityJoinType = 'customer' | 'vendor'

// Helper comment: all list methods should use LEFT JOINs to include
// display_name from customers/vendors and name from accounts
