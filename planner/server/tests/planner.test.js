import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { mergeBrowserPlan } from "../../src/app/plan-import.js";
import { emptyPlan } from "../../src/app/planner-data.js";
import { createApp } from "../app.js";
import { createAccountStore } from "../db/accounts.js";
import { createPlanStore } from "../db/plans.js";
import { createPool } from "../db/pool.js";
import { createProjectMemberStore } from "../db/project-members.js";

const day = "2026-12-07";
const projectId = "verification-project";
const password = "integration-fixture-password";

function task(id, title, project = "") {
  return {id, title, projectId: project, done: false, day, due: "", minutes: 0,
    subtasks: [{id: `check-${id}`, title: "Fixture checklist", done: true}]};
}

test("browser import preserves account data and is idempotent", () => {
  const current = emptyPlan();
  current.tasks.push(task("first", "Account version"));
  current.journal.daily[day] = "Account journal";
  const browser = emptyPlan();
  browser.tasks.push(task("first", "Browser version"), task("second", "Browser-only task"));
  browser.tasks[0].subtasks.push({id: "additional-check", title: "Browser-only checklist item", done: false});
  browser.journal.daily[day] = "Browser journal";
  browser.journal.daily["2026-12-08"] = "Browser-only journal";

  const merged = mergeBrowserPlan(current, browser);
  assert.deepEqual(merged.tasks.map(({title}) => title), ["Account version", "Browser-only task"]);
  assert.equal(merged.tasks[0].subtasks.length, 2);
  assert.equal(merged.journal.daily[day], "Account journal");
  assert.equal(merged.journal.daily["2026-12-08"], "Browser-only journal");
  assert.equal(mergeBrowserPlan(merged, browser), merged);
  assert.equal(current.tasks[0].subtasks.length, 1);
});

test("authentication, private storage and project sharing through Express and MySQL", {timeout: 30000}, async (t) => {
  const pool = createPool();
  const app = createApp({accounts: createAccountStore(pool), plans: createPlanStore(pool), members: createProjectMemberStore(pool)});
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const namespace = randomUUID();
  const emails = ["owner", "member", "outsider"].map((role) => `${role}-${namespace}@example.test`);

  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    try {
      await pool.execute("DELETE FROM users WHERE email IN (?, ?, ?)", emails);
    } finally {
      await pool.end();
    }
  });

  function request(path, {method = "GET", session, body, accountId = session?.id, requestOrigin = origin} = {}) {
    return fetch(`${origin}/api/${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(session ? {Cookie: session.cookie} : {}),
        ...(accountId ? {"X-Planner-Account": accountId} : {}),
        ...(body === undefined ? {} : {"Content-Type": "application/json", Origin: requestOrigin}),
      },
    });
  }

  function register(email) {
    return request("auth/register", {method: "POST", body: {email, displayName: email.split("-")[0], password}});
  }

  async function login(email) {
    const response = await request("auth/login", {method: "POST", body: {email, password}});
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/i);
    const {user} = await response.json();
    assert.equal(user.email, email);
    return {id: user.id, cookie: cookie.split(";")[0]};
  }

  async function save(session, plan, revision) {
    return request("plan", {method: "PUT", session, body: {plan, revision}});
  }

  for (const email of emails) assert.equal((await register(email)).status, 201);
  assert.equal((await register(emails[0].toUpperCase())).status, 409);
  const incorrect = await request("auth/login", {method: "POST", body: {email: emails[0], password: "incorrect-password"}});
  assert.equal(incorrect.status, 401);
  const owner = await login(emails[0]);
  const member = await login(emails[1]);
  const outsider = await login(emails[2]);
  assert.equal((await request("plan")).status, 401);

  const plan = emptyPlan();
  plan.projects.push({id: projectId, title: "Shared fixture", description: "Shared description",
    reviews: [{id: "review", title: "Private retrospective", body: "Private review body", day}]});
  plan.tasks.push(task("shared-task", "Visible project task", projectId), task("private-task", "Private planner task"));
  plan.journal.daily[day] = "Private daily journal";
  plan.blocks.push({id: "private-block", task: "shared-task", day, start: "10:00", end: "11:00"});
  assert.deepEqual(await (await save(owner, plan, 0)).json(), {revision: 1});
  assert.equal((await save(owner, plan, 0)).status, 409);
  const parallel = await Promise.all([save(owner, plan, 1), save(owner, plan, 1)]);
  assert.deepEqual(parallel.map(({status}) => status).sort(), [200, 409]);
  assert.deepEqual(await (await request("plan", {session: member})).json(), {plan: null, revision: 0});
  assert.equal((await request("plan", {method: "PUT", session: member, accountId: owner.id, body: {plan, revision: 2}})).status, 409);

  const membership = `projects/${projectId}/members`;
  const details = `projects/shared/${owner.id}/${projectId}`;
  const invite = (session) => request(membership, {method: "POST", session, body: {email: emails[1]}});
  assert.equal((await request(details, {session: member})).status, 404);
  assert.equal((await invite(outsider)).status, 404);
  assert.equal((await invite(owner)).status, 201);
  const duplicate = await (await invite(owner)).json();
  assert.equal(duplicate.members.length, 1);
  assert.equal((await request(details, {session: outsider})).status, 404);
  assert.equal((await request(membership, {session: member})).status, 404);
  const sharedList = await (await request("projects/shared", {session: member})).json();
  assert.equal(sharedList.projects[0].id, projectId);
  const {project} = await (await request(details, {session: member})).json();
  assert.equal(project.title, "Shared fixture");
  assert.equal(project.tasks.length, 1);
  assert.equal(project.tasks[0].subtasks[0].done, true);
  assert.doesNotMatch(JSON.stringify(project), /Private|private-block|showOnSchedule|reviews|journal/);
  assert.equal((await request(`${membership}/${member.id}`, {method: "DELETE", session: outsider, body: {}})).status, 404);
  assert.equal((await request(`${membership}/${member.id}`, {method: "DELETE", session: owner, body: {}})).status, 204);
  assert.equal((await request(details, {session: member})).status, 404);

  assert.equal((await invite(owner)).status, 201);
  const withoutProject = {...plan, projects: [], tasks: plan.tasks.filter((item) => !item.projectId), blocks: []};
  assert.equal((await save(owner, withoutProject, 2)).status, 200);
  assert.equal((await save(owner, plan, 3)).status, 200);
  assert.equal((await request(details, {session: member})).status, 404);
  assert.equal((await request("auth/logout", {method: "POST", session: owner, body: {}, requestOrigin: "http://localhost:9"})).status, 403);
  assert.equal((await request("auth/logout", {method: "POST", session: owner, body: {}})).status, 204);
  assert.equal((await request("plan", {session: owner})).status, 401);
  const restored = await (await request("plan", {session: await login(emails[0])})).json();
  assert.equal(restored.plan.journal.daily[day], "Private daily journal");
  assert.equal(restored.revision, 4);
});
