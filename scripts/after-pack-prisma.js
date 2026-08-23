const fs = require("node:fs");
const path = require("node:path");

module.exports = async function afterPackPrisma(context) {
  const src = path.join(context.packager.projectDir, "node_modules", ".prisma", "client");
  const destDir = path.join(
    context.appOutDir,
    "resources",
    "app",
    "node_modules",
    ".prisma",
    "client",
  );
  if (!fs.existsSync(src)) throw new Error(`after-pack-prisma: generated client missing at ${src}`);
  fs.mkdirSync(destDir, { recursive: true });
  let skipped = 0;
  for (const entry of fs.readdirSync(src)) {
    const st = fs.lstatSync(path.join(src, entry));
    if (!st.isFile()) {
      skipped += 1;
      continue;
    }
    fs.copyFileSync(path.join(src, entry), path.join(destDir, entry));
  }
  if (skipped > 0)
    console.log(`[after-pack-prisma] skipped ${skipped} non-regular entries (symlinks)`);
  const copied = fs.readdirSync(destDir);
  console.log(
    `[after-pack-prisma] copied ${copied.length} files -> ${path.relative(context.packager.projectDir, destDir)}`,
  );
  console.log(`[after-pack-prisma] engine present: ${copied.some((f) => f.endsWith(".node"))}`);
};
