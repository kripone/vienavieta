// VZD kadastra atvērto datu imports atsevišķā procesā (palaiž src/lib/importers/cadastre.ts importCadastre).
import "dotenv/config";
import { runCadastreImport } from "../src/lib/importers/cadastre";

runCadastreImport()
  .then((r) => { console.log(JSON.stringify(r)); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
