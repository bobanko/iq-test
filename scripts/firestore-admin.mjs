// Admin tasks on the live Firestore, with the Firebase CLI login (run `firebase login` once).
// The project owner's token bypasses firestore.rules, so be careful.
//
//   node scripts/firestore-admin.mjs rules                      print the deployed Firestore rules
//   node scripts/firestore-admin.mjs migrate-public-profiles    copy name + country of every user-data/{uid}
//        [--dry-run]                                            into public-profiles/{uid}
//   node scripts/firestore-admin.mjs add-admin <uid>            create admins/{uid}
//   node scripts/firestore-admin.mjs list-admins
//
// Node 22+.

import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PROJECT_ID = "iq-test-c1b9f";
const DOCS_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function getAccessToken() {
  // any CLI call refreshes the stored access token when it expired
  execSync("firebase projects:list", { stdio: "ignore", shell: true });

  const storePath = path.join(os.homedir(), ".config", "configstore", "firebase-tools.json");
  const token = JSON.parse(fs.readFileSync(storePath, "utf8")).tokens?.access_token;
  if (!token) throw new Error("no Firebase CLI login, run `firebase login`");
  return token;
}

const token = getAccessToken();

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`${response.status} ${JSON.stringify(body.error ?? body)}`);
  return body;
}

async function listDocuments(collectionId) {
  const docs = [];
  let pageToken = "";
  do {
    const page = await api(
      `${DOCS_URL}/${collectionId}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`,
    );
    docs.push(...(page.documents ?? []));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return docs;
}

const docId = (docName) => docName.split("/").at(-1);

async function printRules() {
  const release = await api(
    `https://firebaserules.googleapis.com/v1/projects/${PROJECT_ID}/releases/cloud.firestore`,
  );
  const ruleset = await api(`https://firebaserules.googleapis.com/v1/${release.rulesetName}`);
  console.log(`// ${release.rulesetName}, updated ${release.updateTime}\n`);
  ruleset.source.files.forEach((file) => console.log(file.content));
}

async function migratePublicProfiles({ dryRun }) {
  const users = await listDocuments("user-data");
  const writes = [];

  for (const user of users) {
    const fields = {};
    for (const key of ["displayName", "countryCode"]) {
      const value = user.fields?.[key]?.stringValue;
      if (typeof value === "string") fields[key] = { stringValue: value };
    }
    if (!Object.keys(fields).length) continue;

    writes.push({
      update: { name: `${DOCS_URL.replace("https://firestore.googleapis.com/v1/", "")}/public-profiles/${docId(user.name)}`, fields },
      updateMask: { fieldPaths: Object.keys(fields) },
    });
  }

  console.log(`user-data: ${users.length}, public profiles to write: ${writes.length}`);
  if (dryRun) return;

  for (let i = 0; i < writes.length; i += 400) {
    await api(`${DOCS_URL.replace("/documents", "/documents:commit")}`, {
      method: "POST",
      body: JSON.stringify({ writes: writes.slice(i, i + 400) }),
    });
  }
  console.log("done");
}

async function addAdmin(uid) {
  if (!uid) throw new Error("usage: add-admin <uid>");
  await api(`${DOCS_URL}/admins?documentId=${encodeURIComponent(uid)}`, {
    method: "POST",
    body: JSON.stringify({ fields: { addedAt: { timestampValue: new Date().toISOString() } } }),
  });
  console.log(`admins/${uid} created`);
}

async function listAdmins() {
  (await listDocuments("admins")).forEach((admin) => console.log(docId(admin.name)));
}

const [command, arg] = process.argv.slice(2);
const commands = {
  rules: printRules,
  "migrate-public-profiles": () => migratePublicProfiles({ dryRun: process.argv.includes("--dry-run") }),
  "add-admin": () => addAdmin(arg),
  "list-admins": listAdmins,
};

if (!commands[command]) {
  console.log(`commands: ${Object.keys(commands).join(", ")}`);
  process.exit(1);
}
await commands[command]();
