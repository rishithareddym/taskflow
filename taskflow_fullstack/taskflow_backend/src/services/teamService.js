const Task = require("../models/Task");
const Project = require("../models/Project");

/**
 * Returns { [userId]: activeTaskCount } for the given workspace, counting
 * only tasks that are not yet done. Used to factor current workload into
 * AI assignment decisions and to show team workload on the dashboard.
 */
async function getWorkloadByMember(workspaceId) {
  const rows = await Task.aggregate([
    { $match: { workspace: workspaceId, status: { $ne: "done" }, assignee: { $ne: null } } },
    { $group: { _id: "$assignee", count: { $sum: 1 } } },
  ]);
  const map = {};
  rows.forEach((r) => { map[r._id.toString()] = r.count; });
  return map;
}

/**
 * Returns { [userId]: projectCount } — number of distinct projects a member
 * is on within the workspace.
 */
async function getProjectCountByMember(workspaceId) {
  const rows = await Project.aggregate([
    { $match: { workspace: workspaceId } },
    { $unwind: "$members" },
    { $group: { _id: "$members", projects: { $addToSet: "$_id" } } },
  ]);
  const map = {};
  rows.forEach((r) => { map[r._id.toString()] = r.projects.length; });
  return map;
}

module.exports = { getWorkloadByMember, getProjectCountByMember };
