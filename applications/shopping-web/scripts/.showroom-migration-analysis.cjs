const fs = require("fs");
const parser = require("@babel/parser");
const traverse = require("@babel/traverse").default;

const file = "src/pages/showroom/Showroom3DExperience.jsx";
const code = fs.readFileSync(file, "utf8");

const ast = parser.parse(code, {
  sourceType: "module",
  plugins: ["jsx"],
  errorRecovery: false
});

const declarations = [];
const imports = [];

function namesOf(node) {
  if (!node) return [];

  if (
    node.type === "FunctionDeclaration" ||
    node.type === "ClassDeclaration"
  ) {
    return node.id ? [node.id.name] : [];
  }

  if (node.type === "VariableDeclaration") {
    return node.declarations.flatMap(d => {
      if (d.id.type === "Identifier") return [d.id.name];
      return [];
    });
  }

  return [];
}

for (const node of ast.program.body) {
  if (node.type === "ImportDeclaration") {
    imports.push({
      source: node.source.value,
      names: node.specifiers.map(s => s.local.name),
      line: node.loc.start.line
    });
    continue;
  }

  let declaration = node;

  if (
    node.type === "ExportNamedDeclaration" ||
    node.type === "ExportDefaultDeclaration"
  ) {
    declaration = node.declaration;
  }

  const names = namesOf(declaration);
  if (!names.length) continue;

  declarations.push({
    names,
    start: node.start,
    end: node.end,
    lineStart: node.loc.start.line,
    lineEnd: node.loc.end.line,
    dependencies: new Set(),
    externalImports: new Set()
  });
}

const declarationByName = new Map();

for (const entry of declarations) {
  for (const name of entry.names) {
    declarationByName.set(name, entry);
  }
}

traverse(ast, {
  Program(path) {
    path.scope.crawl();

    for (const entry of declarations) {
      const owner = path.get("body").find(p =>
        p.node.start === entry.start
      );

      if (!owner) continue;

      owner.traverse({
        ReferencedIdentifier(refPath) {
          const binding = refPath.scope.getBinding(refPath.node.name);
          if (!binding) return;

          if (binding.scope.path.isProgram()) {
            const target = declarationByName.get(refPath.node.name);
            if (target && target !== entry) {
              entry.dependencies.add(refPath.node.name);
            }
          }

          const importNode = binding.path.findParent(p =>
            p.isImportDeclaration()
          );

          if (importNode) {
            entry.externalImports.add(refPath.node.name);
          }
        }
      });
    }

    path.stop();
  }
});

console.log("\n========== EXTERNAL IMPORTS ==========");

for (const item of imports) {
  console.log(
    `L${item.line} | ${item.source} | ${item.names.join(", ")}`
  );
}

console.log("\n========== DECLARATION DEPENDENCIES ==========");

for (const entry of declarations) {
  console.log(
    `L${entry.lineStart}-${entry.lineEnd} | ${entry.names.join(", ")}`
  );

  console.log(
    "  LOCAL:",
    [...entry.dependencies].join(", ") || "none"
  );

  console.log(
    "  IMPORTS:",
    [...entry.externalImports].join(", ") || "none"
  );
}

console.log("\n========== ROOM COMPONENT VERIFICATION ==========");

const required = [
  "Metal",
  "RoomShell",
  "ShelfProduct",
  "WallShelves",
  "FabricGarment",
  "ClothingRail",
  "Mannequin",
  "LoungeChair",
  "DisplayTable",
  "ProductBillboard",
  "SignatureCollectionStage",
  "LegacyBoutiqueScene",
  "CameraMotion",
  "FloatingFrame",
  "BoutiqueScene",
  "ProductImageCard",
  "pickRoomProducts",
  "ArtDecoArch",
  "ArtDecoPendant",
  "ArtDecoGallery",
  "ElectronicsScene",
  "IndustrialFan",
  "IndustrialAtelier",
  "MediterraneanArch",
  "MediterraneanPlant",
  "MediterraneanHouse",
  "AnimatedNeonRing",
  "FutureGallery",
  "ConceptRoomScene",
  "Showroom3DExperience"
];

for (const name of required) {
  const entry = declarationByName.get(name);

  console.log(
    `${entry ? "FOUND" : "MISSING"} | ${name}` +
    (entry ? ` | L${entry.lineStart}-${entry.lineEnd}` : "")
  );
}

console.log("\n========== SUMMARY ==========");
console.log("Declarations:", declarations.length);
console.log("Imports:", imports.length);
console.log("Source lines:", code.split(/\r?\n/).length);
console.log("AST_PARSE_SUCCESS");
