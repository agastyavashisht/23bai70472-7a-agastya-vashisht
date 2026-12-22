import { useCallback, useLayoutEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { run, user, identities, openSample, returnToHub } from "./previewData";
import WorkspaceHub from "../src/pages/Workspaces/WorkspaceHub";
// Sample IDs restart on reload. Keep the last class within this preview only.
const lastClasses = new Map();
const previewStorage = {
  getItem: (key) => lastClasses.get(key),
  setItem: (key, value) => lastClasses.set(key, value),
};
export default function WorkspacePreview({ who, select, leave }) {
  const navigate = useNavigate();
  const studentClass = useLocation().state?.students || "";
  useLayoutEffect(returnToHub, []);
  const request = useCallback((payload) => run(user(who), payload), [who]);
  function open(room, path) {
    if (!openSample(room, who))
      throw new Error("Class access changed. Refresh your workspace.");
    navigate("/" + (path || room.role));
  }
  return (
    <>
      <div className="ws-demo">
        <b>Preview</b>
        <span>Sample data · Resets on reload</span>
        <select
          aria-label="Sample account"
          value={who}
          onChange={(e) => select(e.target.value)}
        >
          {Object.entries(identities).map(([id, name]) => (
            <option key={id} value={id}>
              {id === "teacher"
                ? "Teacher · "
                : id === "student"
                  ? "Student · "
                  : ""}
              {id === "owner"
                ? "Institute admin · Dr. Kavya Rao"
                : id === "instructor"
                  ? "Invited teacher · instructor@example.edu"
                  : name}
            </option>
          ))}
        </select>

        {location.protocol !== "file:" && (
          <button onClick={leave}>Exit preview</button>
        )}
      </div>
      <WorkspaceHub
        key={who}
        studentClass={studentClass}
        accountId={"demo:" + who}
        recentStorage={previewStorage}
        preview
        sampleDashboard={
          ["teacher", "student", "admin"].includes(who) ? who : null
        }
        request={request}
        email={user(who).email}
        open={open}
        leave={leave}
      />
    </>
  );
}
