// Compatibility entry point: dry-run only. Use the guarded migration after backup.
require("./migrate");
console.error(
  "The unsafe date migration was retired. Run npm run migrate for a dry-run; no dates were modified.",
);
