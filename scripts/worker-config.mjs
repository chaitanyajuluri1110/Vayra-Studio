// Prepare dist/server/worker.json for a standalone Cloudflare deployment.
import { readFileSync, writeFileSync } from "node:fs";
const [name, id, dbName = name + "-db"] = process.argv.slice(2);
if (
  !/^[a-zA-Z0-9_-]{1,64}$/.test(dbName) ||
  !/^[a-z][a-z0-9-]{2,49}$/.test(name || "") ||
  !/^[a-f0-9-]{36}$/.test(id || "") ||
  /^0{8}-0{4}/.test(id)
)
  throw Error(
    "Usage: node scripts/worker-config.mjs WORKER_NAME D1_DATABASE_ID",
  );
const config = JSON.parse(readFileSync("dist/server/wrangler.json", "utf8"));
const manifest = JSON.parse(readFileSync(".openai/hosting.json", "utf8"));
if (!manifest.standalone)
  throw Error("Use the standalone source ZIP to deploy independently.");
const {
  main,
  compatibility_flags,
  compatibility_date,
  no_bundle,
  assets,
  rules,
} = config;
const worker = {
  name,
  keep_vars: true,
  main,
  compatibility_flags,
  compatibility_date,
  no_bundle,
  assets,
  rules,
  d1_databases: [
    {
      binding: "DB",
      database_id: id,
      database_name: dbName,
      migrations_dir: "../../drizzle",
    },
  ],
};
const indexName = process.argv[5];
if (indexName) {
  if (!/^[a-z][a-z0-9-]{2,49}$/.test(indexName))
    throw Error("Invalid Vectorize index name");
  worker.ai = { binding: "AI" };
  worker.vectorize = [{ binding: "VAYRA_INDEX", index_name: indexName }];
}
writeFileSync("dist/server/worker.json", JSON.stringify(worker, null, 2));
console.log(
  "Worker configuration prepared. Configure secrets on the server before use.",
);
