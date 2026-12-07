import { useState } from "react";
import type { FirebaseApp } from "firebase/app";
import type { Workspace } from "../storage/workspace";

export function WorkspaceSync({ app, uid, workspace, onRestore }: {
  app: FirebaseApp; uid: string; workspace: Workspace; onRestore: (workspace: Workspace) => void;
}) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(action: "save" | "restore" | "remove") {
    setBusy(true);
    setMessage("");
    try {
      const cloud = await import("../services/workspaceCloud");
      if (action === "save") {
        setRevision(await cloud.saveCloudWorkspace(app, uid, workspace, revision));
        setMessage("Cloud backup saved.");
      } else if (action === "restore") {
        const backup = await cloud.readCloudWorkspace(app, uid);
        if (!backup) {
          setRevision(0);
          setMessage("This account has no cloud backup yet.");
        } else if (window.confirm("Restore the saved cloud workspace and replace this browser’s current workspace?")) {
          onRestore(backup.workspace);
          setRevision(backup.revision);
          setMessage("Cloud backup restored.");
        }
      } else if (window.confirm("Delete your cloud backup? The workspace in this browser will stay here.")) {
        await cloud.removeCloudWorkspace(app, uid);
        setRevision(0);
        setMessage("Cloud backup deleted.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Cloud backup is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel content-panel pipeline-section" aria-label="Workspace backup">
    <h2>Workspace backup</h2>
    <p>Save your profile, drafts, and outreach history to your Firebase account to open them on another device.</p>
    <div className="sample-actions">
      <button type="button" className="button secondary" disabled={busy} onClick={() => void run("save")}>Save to cloud</button>
      <button type="button" className="button secondary" disabled={busy} onClick={() => void run("restore")}>Restore from cloud</button>
      <button type="button" className="button text-button" disabled={busy} onClick={() => void run("remove")}>Delete cloud backup</button>
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}
