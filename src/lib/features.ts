/**
 * Screens that wait for tools on the grocery MCP server. While one is off, nothing links to it
 * and a direct link explains that it isn't available. See `createGroceryApi` for adding the calls.
 */
export const features: { recipes: boolean; households: boolean } = {
  recipes: false,
  households: false,
};
