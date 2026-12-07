import { deleteDoc, doc, getDocFromServer, getFirestore, runTransaction } from "firebase/firestore";
import type { FirebaseApp } from "firebase/app";
import { parseWorkspace, type Workspace } from "../storage/workspace";

function workspaceDocument(app: FirebaseApp, uid: string) {
  return doc(getFirestore(app), "firstreach_workspaces", uid);
}

export async function readCloudWorkspace(app: FirebaseApp, uid: string) {
  const saved = await getDocFromServer(workspaceDocument(app, uid));
  if (!saved.exists()) return null;
  const value = saved.data();
  if (!Number.isSafeInteger(value.revision) || value.revision < 1 || typeof value.payload !== "string" ||
      JSON.parse(value.payload)?.schemaVersion !== 2) throw new Error("The cloud backup could not be read.");
  return { revision: value.revision as number, workspace: parseWorkspace(value.payload) };
}

export async function saveCloudWorkspace(app: FirebaseApp, uid: string, workspace: Workspace, previousRevision: number) {
  const payload = JSON.stringify(workspace);
  if (new TextEncoder().encode(payload).length > 700_000) throw new Error("This workspace is too large to back up.");
  const target = workspaceDocument(app, uid);
  return runTransaction(getFirestore(app), async transaction => {
    const current = await transaction.get(target);
    const revision = current.exists() ? current.data().revision : 0;
    if (revision !== previousRevision) throw new Error("A newer cloud backup exists. Check it before saving.");
    transaction.set(target, { payload, revision: previousRevision + 1 });
    return previousRevision + 1;
  });
}

export async function removeCloudWorkspace(app: FirebaseApp, uid: string) {
  await deleteDoc(workspaceDocument(app, uid));
}
