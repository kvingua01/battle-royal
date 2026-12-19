// Hand-drawn silhouettes on a 16-pixel grid.
const paths = {
  Sword: "M1 13h2v-2h2V9H3V7h4V5h2V3h2V1h4v4h-2v2h-2v2H9v4H7v-2H5v2H3v2H1Z",
  Dagger: "M2 12h2v-2h2V8H4V6h4V4h2V2h4v4h-2v2h-2v4H8v-2H6v2H4v2H2Z",
  Axe: "M1 13h2v-2h2V9h2V7H4V4h2V2h4V1h2v2h2v3h1v4h-2v2h-2V9H9v2H7v2H5v2H1Z",
  Hammer:
    "M2 13h2v-2h2V9h2V7H6V5H4V3h2V1h5v2h2v2h2v5h-2v2h-2v-2H9v1H8v2H6v2H2Z",
  Spear: "M1 14h1v-2h2v-2h2V8h2V6h1V4h2V2h4v4h-2v2h-2V7h-1v2H8v2H6v2H4v2H1Z",
  Trident: "M2 2h2v5h3V1h2v6h3V2h2v7H9v6H7V9H2Z",
  Pickaxe:
    "M1 13h2v-2h2V9h2V7h2V5H6V4H2V2h7v1h2v1h2v3h1v7h-2v-4h-1V7h-1v2H9v2H7v2H5v2H1Z",
  Shovel: "M1 12h2v-2h2V8h2V4h2V2h6v6h-2v2H9v1H7v2H5v2H1Z",
  Helmet: "M2 5h2V3h8v2h2v8h-3V9H5v4H2Z",
  Chestplate: "M1 3h4v2h6V3h4v5h-2v6H3V8H1Z",
  Leggings: "M3 2h10v12H9V8H7v6H3Z",
  Boots: "M3 4h4v9H1v-3h2Zm6 0h4v6h2v3H9Z",
  Bow: "M3 1h4v2h3v2h2v2h2v2h-2v2h-2v2H7v2H3v-2h3v-2h3V9h2V7H9V5H6V3H3ZM3 3h1v10H3Z",
  Crossbow: "M1 5h3V3h3V1h2v2h3v2h3v4h-2V7h-2V5H9v10H7V5H5v2H3v2H1Z",
  Potion: "M6 1h4v2H9v3h3v2h2v5h-2v2H4v-2H2V8h2V6h3V3H6Z",
  Food: "M8 4V2h2V1h3v2h-2v1h2v2h2v5h-2v3H9v-1H7v1H3v-3H1V6h2V4Z",
  Stick: "M1 13h2v-2h2V9h2V7h2V5h2V3h2V1h2v4h-2v2h-2v2H9v2H7v2H5v2H1Z",
  Arrow: "M7 1h2v2h2v2h1v1H9v6h2v3H9v-1H7v1H5v-3h2V6H4V5h1V3h2Z",
  Upgrade: "M7 1h2v3h2v2h4v3h-4v2H9v4H7v-4H5V9H1V6h4V4h2Z",
  Block: "M2 2h12v12H2Z",
  Material: "M1 9h2V7h2V5h8v2h2v4h-2v2H1Z",
};
export function iconData(b, food, color) {
  let k = paths[b]
    ? b
    : b.includes("Potion")
      ? "Potion"
      : food
        ? "Food"
        : b.includes("block")
          ? "Block"
          : "Material";
  let tint =
    color ||
    {
      Stick: "#cd9359",
      Potion: "#ff80ca",
      Food: "#ff9257",
      Block: "#b17b46",
      Arrow: "#e8eeff",
    }[k] ||
    "#ffce73";
  return { path: paths[k], tint };
}
export function glyph(i, b, food, color) {
  const { path, tint } = iconData(b, food, color);
  return (
    '<svg viewBox="0 0 16 16" style="color:' +
    tint +
    '" shape-rendering="crispEdges"><path d="' +
    path +
    '"/></svg>'
  );
}
