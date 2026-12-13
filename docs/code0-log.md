# Code0 (CodeZero) Development Log

**Project:** FairShare, a group expense splitter built with the MERN stack
**Tool:** CodeZero (Code0) VS Code extension by Frigga, with GitHub Copilot CLI as its coding agent

Every claim in this log can be checked in the code, the git history, a test run or a screenshot. The last section lists the commands.

## Working method

I used Code0 to plan, review and generate focused pieces of work, and treated its output as a draft: I read the code it produced, ran the tests and checked behaviour before merging. The agent's work was done on a separate branch (`code0/c-users-manas-code0-plans-group-expense-endpoint`) so the diff could be reviewed against `main`.

## Summary

| # | Activity | Area | Where to check |
|---|---|---|---|
| 1 | Review of the Mongoose models | Database integration, validation | `server/src/models/`, `errorHandler.js` |
| 2 | Plan and build the expense endpoint | API creation | Branch `code0/...`, commit `d4f42b3`, `expenseController.js`, 8 tests |
| 3 | Tests for the ledger endpoints | Testing | Commit `3fdf34e`, `ledgerRoutes.test.js`, 7 tests |
| 4 | Code Graph and Feature Mapping | Application understanding | Three screenshots, route count |
| 5 | Read-only audit of the repo and of this log | Verification | `docs/audit-report.md`, fix commits |

## What Code0 did and did not do

Activities 1 to 4 used Code0. Activity 5 used GitHub Copilot with read-only instructions. The rest of the project (split and balance services, auth, group routes, ledger controller, React frontend) I wrote with help from a general-purpose AI chat assistant (Claude), which I also used to help me evaluate Code0's output. In every case I ran the code, the tests and the app myself and made the final decisions.

---

## 1. Review of the Mongoose models

**Area:** database integration and validation

**Task:** have Code0 review my four models (User, Group, Expense, Settlement) for gaps that could produce wrong balances.

**Design decisions that came out of the review, and where they show in the code:**

| Question raised | Decision | Evidence in the repo |
|---|---|---|
| Should payer and split users be checked against group membership, and duplicate or empty splits rejected? | Yes | Membership of the payer and every participant is checked in `expenseController.js` before splits are built. Duplicate and empty splits are rejected in the `Expense.js` hook |
| Should percentage splits be stored as percentages? | No | `Expense.js` stores final integer paise per user plus `splitType`; `splitService.js` converts percentages before saving (covered by `splitService.test.js`) |
| Can update operations bypass the validation hooks? | Avoided by design | The API has no update route for expenses or settlements, only create, list and delete (see the route list in Section 2) |
| Can a group have duplicate members, or a creator who is not a member? | No | `Group.js` hook rejects both |
| Are settlements validated enough? | Mostly | `Settlement.js` hook rejects self-settlement; membership and "you must be involved" checks are in `ledgerController.js`. I did not cap a settlement at the payer's balance, because net balance is not pairwise debt and a cap would block legitimate payments |
| Are indexes missing for balance queries? | No | Balances load all expenses of one group, which the existing `{ group, date }` index serves; I added no extra indexes |
| Are duplicate emails handled? | Yes | `errorHandler.js` maps duplicate-key errors (code 11000) to 409; `User.js` has a unique email |
| Are transactions needed? | No | Balances are computed from expenses and settlements (`balanceService.js`), never stored, and each write is a single document, so there is no multi-document state to protect |

**Result:** stricter Group, Expense and Settlement validation, the hooks throw errors instead of using a `next` callback, and `errorHandler.js` maps Mongoose validation errors to 400, bad ids to 400 (`Invalid id`) and duplicate keys to 409.

---

## 2. Planning and building the expense endpoint

**Area:** API creation

**Task:** use Code0's planning feature to add `POST /api/groups/:id/expenses` with tests, reusing my existing split service and middleware.

**Where it is:** branch `code0/c-users-manas-code0-plans-group-expense-endpoint`, commit `d4f42b3`, merged into `main`.

**Constraints I gave the plan, and where they show in the code:**

| Constraint | Evidence |
|---|---|
| Extend the existing `groupRoutes.js` and reuse `protect`, `loadGroup`, `validate` and `AppError` | The route is defined in `groupRoutes.js`; the controller throws `AppError` |
| Optional `paidBy`, defaulting to the logged-in user, and it must be a group member | `expenseController.js`: `req.body.paidBy \|\| req.user._id`, then a membership check |
| Validate the body per split type with zod and check ObjectIds | `createExpenseSchema` is a zod discriminated union on `splitType`; every schema is `.strict()` |
| Tests set `JWT_SECRET` before importing the app | First lines of `expenseRoutes.test.js` |

**Route order** (`groupRoutes.js`):

`protect` → `validateGroupId` → `loadGroup` → `validate(createExpenseSchema)` → `createExpense`

`loadGroup` runs before body validation, so a missing group or a non-member gets 404 whatever the body contains.

**Controller behaviour** (`expenseController.js`): the payer and every participant are checked for group membership before `buildSplits` is called and before `Expense.create`, so a rejected request saves nothing.

**Tests** (`expenseRoutes.test.js`, 8 tests): saves equal splits and defaults the payer to the authenticated user; accepts an explicit member payer and saves exact splits; saves percentage splits computed by the split service; requires authentication; rejects invalid group and participant ObjectIds; rejects a missing group; rejects a payer or participant who is not a group member; rejects malformed or inconsistent split input without saving.

**Test database:** the API tests connect with `dbName: 'fairshare_test'` and check the connected database name before running.

**Full route list (15), as counted from the source:**

| Method | Path |
|---|---|
| POST | `/api/auth/register` |
| POST | `/api/auth/login` |
| GET | `/api/auth/me` |
| POST, GET | `/api/groups` |
| GET | `/api/groups/:id` |
| POST | `/api/groups/:id/members` |
| POST, GET | `/api/groups/:id/expenses` |
| DELETE | `/api/groups/:id/expenses/:expenseId` |
| GET | `/api/groups/:id/balances` |
| GET | `/api/groups/:id/simplify` |
| POST, GET | `/api/groups/:id/settlements` |
| GET | `/api/health` |

---

## 3. Tests for the ledger endpoints

**Area:** testing

**Task:** have Code0 write Jest and Supertest tests for the balances, simplify, settlements, expense list and delete-expense endpoints without changing source files.

**Where it is:** branch `feature/ledger-tests`, commit `3fdf34e`, file `server/src/tests/ledgerRoutes.test.js` (7 tests):
- returns balances and simplified transfers after an expense
- returns group expenses
- returns zero balances after a settlement
- returns 404 to a non-member
- rejects self-settlements and settlements with non-members
- forbids recording a settlement when the authenticated user is not involved
- allows the payer and creator to delete expenses, but forbids other members

The run exercises 200, 201, 400, 403 and 404 responses.

**Safety of the test database:** `ledgerRoutes.test.js` and `expenseRoutes.test.js` both connect with `dbName: 'fairshare_test'`, check the connected name, and drop the database (in `beforeEach` and `afterAll`) only when the connected name is `fairshare_test`.

**Result:** 4 suites, 42 tests passing (8 expense, 7 ledger, 12 balance, 15 split).

> 📸 **Screenshot:** full test run
> ![42 tests passing](screenshots/tests-42-passing.png)

---

## 4. Understanding the architecture: Code Graph and Feature Mapping

**Area:** application understanding

**Task:** use Code0's Graph tab and Functions tab (Feature Mapping) on the finished project.

**Code Graph:** the footer reports 14 nodes and 22 edges, in two separate clusters (client and server). On the server side the graph shows `models` and `utils` as leaves that depend on no other application layer, and routes depending on controllers and middleware. The two clusters are not connected because the graph follows imports, and the client and server talk over HTTP at runtime.

**Feature Mapping:** it listed 8 features, including "Fairshare API" with 15 routes. I counted the routes in the source myself (see the table in Section 2) and the number matches.

> 📸 **Screenshot:** Code Graph
> ![Code Graph](screenshots/code-graph.png)

> 📸 **Screenshot:** Feature Mapping, Fairshare API (15 routes)
> ![Feature Mapping: API](screenshots/feature-mapping-api.png)

> 📸 **Screenshot:** Feature Mapping trace of the expense route (compare with the route order in Section 2)
> ![Feature Mapping: expense trace](screenshots/feature-mapping-expense-trace.png)

**Limitation:** Code0's strongest features (organisation-wide, multi-repository context) add little for a single small application.

---

## 5. Read-only audit of the repository and of this log

**Area:** verification

**Task:** after drafting this log, I had GitHub Copilot audit the repository with read-only instructions, check each claim in my draft log against the code, the git history and a test run, and mark what it could not verify. Its report is saved unedited in `docs/audit-report.md`.

**What the audit confirmed:** the route count (15), the expense route's middleware order, what each model hook rejects, the error-handler status mappings, 4 suites and 42 passing tests, no tracked `.env` file apart from the two `.env.example` files, and no tracked secrets.

**What it found, and what I did:**

| Finding | Action |
|---|---|
| `expenseRoutes.test.js` dropped the connected database in `afterAll` with no name guard, although my draft log said both test files had one | Added the guard (commit `184a7d5`). A follow-up check found the same gap in the `beforeEach` of that file, so I guarded it as well (commit `test: guard beforeEach database drop in expense tests`) |
| Unused `let mongo;` left in both route test files | Removed (commit `184a7d5`) |
| A leftover Vite template asset (`vite.svg`) | Removed (commit `a5843ea`) |
| `npm run lint` in `client/` failed with three `react-hooks/set-state-in-effect` errors in `AuthContext.jsx`, `GroupsPage.jsx` and `GroupPage.jsx` | Moved the fetches into promise callbacks inside the effects, with a cancel flag and a reload counter; lint now passes (commit `a5843ea`) |
| Many claims in my draft depended on session history that nobody else can check (exact prompts, what the agent said, Postman checks, setup steps) | Removed from this log, or replaced with claims that point to code, commits, tests or screenshots |

**What the audit could not see:** anything that exists only in the CodeZero interface or in chat sessions.

---

## Limitations

- The API tests need a reachable MongoDB (`MONGO_URI`) because the in-memory MongoDB server did not work in my environment. They write only to the `fairshare_test` database and drop it afterwards.
- AI output needs verification: the audit caught a claim in my own draft that the code contradicted.

---

## How to check the claims

| Claim | Command (from the repository root) | Expected |
|---|---|---|
| 15 API routes | `Select-String -Path server\src\app.js,server\src\routes\*.js -Pattern "^(router\|app)\.(get\|post\|put\|patch\|delete)\("` | 15 matching lines |
| No update routes | same command, look for `put` or `patch` | none |
| 42 passing tests | `cd server; npm test -- --runInBand` | 4 suites, 42 tests |
| Client lint passes | `cd client; npm run lint` | no errors |
| Tests use only the test database | `Select-String -Path server\src\tests\*.js -Pattern "fairshare_test"` | matches in both route test files |
| No in-memory server leftovers | `Select-String -Path server\src\tests\*.js,server\package.json -Pattern "mongodb-memory-server\|MongoMemoryServer"` | no output |
| No secrets tracked | `git ls-files \| Select-String "\.env"` | only `.env.example` files |
| Branches and commits | `git branch -a`, `git show --stat d4f42b3`, `git show --stat 3fdf34e` | the files described above |