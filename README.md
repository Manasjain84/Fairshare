# FairShare

Group expense splitter built with the MERN stack. Track shared expenses, split them equally, by exact amounts or by percentage, and get a simplified list of payments that settles the group.

## Overview

When friends share costs on a trip or in a flat, one person pays and everyone else owes them something. After a few expenses nobody is sure who owes whom.

FairShare keeps one ledger per group. It computes every member's net balance from the recorded expenses and payments, and suggests a short list of payments that settles everyone. It records payments, but it does not move real money.

## Features

- **Accounts:** register and log in; sessions use JWT.
- **Groups:** create groups and add members by email (they must already have an account).
- **Expenses:** record an expense paid by any group member and split it **equally**, by **exact amounts** or by **percentage**; list and delete expenses.
- **Balances:** each member's net balance, always recalculated from the ledger.
- **Settle up:** a simplified list of payments that settles the group, and a way to record a payment once it has been made.
- **Group summary:** total spent, number of expenses and your own balance at a glance.
- **Validation and errors:** request bodies are validated with zod, splits must add up exactly, and every error comes back as JSON with a sensible status code.
- **Access control:** only group members can see or change a group, and only the payer or the group creator can delete an expense.

## Technologies

| Layer | Technology |
|---|---|
| Database | MongoDB Atlas with Mongoose |
| Backend | Node.js, Express |
| Frontend | React (Vite), React Router, Axios |
| Auth and security | JWT, bcryptjs, helmet, CORS |
| Validation | zod (request bodies), Mongoose schema hooks (last line of defence) |
| Testing | Jest, Supertest |
| Tooling | ESLint, nodemon |

## Architecture

```
React (Vite)  ──Axios + JWT──▶  Express API  ──Mongoose──▶  MongoDB Atlas
 pages, components               routes → middleware → controllers → services / models
```

### Project structure

```
fairshare/
├── client/                  React app
│   └── src/
│       ├── api/             Axios instance (adds the token to every request)
│       ├── components/      Layout, AddExpenseForm
│       ├── context/         AuthContext (login state)
│       ├── pages/           AuthPage, GroupsPage, GroupPage
│       └── utils/           money formatting and parsing
├── server/
│   └── src/
│       ├── config/          database connection
│       ├── routes/          URL to handler wiring
│       ├── middleware/      auth, group access, validation, error handling
│       ├── controllers/     thin request handlers
│       ├── services/        split and balance logic (pure functions, no database)
│       ├── models/          Mongoose schemas
│       ├── utils/           AppError
│       └── tests/           Jest and Supertest tests
└── docs/                    Code0 log, audit report, screenshots
```

### Data model

| Collection | Fields |
|---|---|
| User | name, email (unique), passwordHash (never returned by queries) |
| Group | name, members (user ids), createdBy |
| Expense | group, description, amount, paidBy, splitType, splits (user + amount), date |
| Settlement | group, from, to, amount, date |

All money is stored as integer **paise** (1 rupee = 100 paise).

### How a request flows: adding an expense

1. The form in `AddExpenseForm` converts rupees to paise and sends `POST /api/groups/:id/expenses` through the Axios instance, which attaches the JWT.
2. `protect` verifies the token and loads the user.
3. `validateGroupId` rejects malformed ids with 400.
4. `loadGroup` loads the group and returns 404 if the user is not a member.
5. `validate(createExpenseSchema)` checks the body with a zod schema that depends on `splitType`.
6. `createExpense` checks that the payer and every participant are group members.
7. `splitService.buildSplits` turns the request into final paise amounts that add up exactly to the total.
8. The `Expense` model validates once more (non-empty, no duplicate users, sums match) and saves.

Balances are not stored. `GET /balances` recalculates them from all expenses and settlements of the group each time.

### Design decisions

- **Integer paise, never floats:** `0.1 + 0.2` is not `0.3` in floating point, and money errors accumulate. Amounts are parsed from text and stored as integers.
- **Equal split rounding:** the amount is divided with floor division and the leftover paise go one each to the first participants in the order given, so the shares always add up. Example: ₹10.00 among 3 people gives 3.34, 3.33 and 3.33.
- **Percentage split rounding:** percentages become basis points (1% = 100) so the arithmetic stays on integers, and leftover paise go to the largest fractional remainders (ties go to the earlier participant).
- **Computed balances:** a payer is credited the full amount and each participant is debited their share; a settlement moves both sides toward zero. Balances always sum to zero, and the code throws if they do not. Because nothing is stored, there is no stored balance that can go out of sync.
- **Debt simplification:** the largest debtor repeatedly pays the largest creditor. This produces at most (people with a non-zero balance − 1) payments. It is **not** guaranteed to be the minimum: finding the true minimum is NP-hard. For example, balances +5, +4, −4, −3, −2 can be settled in 3 payments, while the greedy method needs 4.
- **404 for non-members:** a 403 would confirm that a group exists, so non-members get the same 404 as a missing group.
- **Authentication and authorization are separate middleware:** `protect` answers "who are you?" and `loadGroup` answers "are you in this group?", so no controller can forget the check.
- **Business logic in pure services:** the split and balance code does not touch the database, so it is easy to test and to explain.
- **No updates to financial records:** expenses can be created, listed and deleted, but not edited, so stored splits cannot drift from the validated amount.

### Worked example

| Expense | Paid by | Amount | Split |
|---|---|---|---|
| Dinner | Aman | ₹900 | Equal among Aman, Riya, Karan |
| Hotel | Riya | ₹600 | Equal among Aman, Riya, Karan |

Net balances: Aman +₹400, Riya +₹100, Karan −₹500. Simplified payments: Karan pays Aman ₹400 and Karan pays Riya ₹100.

## API reference

All amounts are in paise. All routes except register, login and health require `Authorization: Bearer <token>`.

| Method | Path | Description | Access |
|---|---|---|---|
| GET | `/api/health` | Health check | Public |
| POST | `/api/auth/register` | Create an account, returns a token | Public |
| POST | `/api/auth/login` | Log in, returns a token | Public |
| GET | `/api/auth/me` | Current user | Logged in |
| POST | `/api/groups` | Create a group | Logged in |
| GET | `/api/groups` | Groups you belong to | Logged in |
| GET | `/api/groups/:id` | Group with member names | Group member |
| POST | `/api/groups/:id/members` | Add a member by email | Group member |
| POST | `/api/groups/:id/expenses` | Add an expense | Group member |
| GET | `/api/groups/:id/expenses` | List expenses, newest first | Group member |
| DELETE | `/api/groups/:id/expenses/:expenseId` | Delete an expense | Payer or group creator |
| GET | `/api/groups/:id/balances` | Net balance per member | Group member |
| GET | `/api/groups/:id/simplify` | Simplified payments that settle the group | Group member |
| POST | `/api/groups/:id/settlements` | Record a payment | Group member involved in the payment |
| GET | `/api/groups/:id/settlements` | List recorded payments | Group member |

### Request examples

Add an expense. `paidBy` is optional and defaults to the logged-in user. `participants` depends on `splitType`:

```json
{
  "description": "Dinner",
  "amount": 90000,
  "splitType": "equal",
  "participants": ["<userId>", "<userId>", "<userId>"]
}
```

```json
{ "description": "Cab", "amount": 50000, "splitType": "exact",
  "participants": [{ "user": "<userId>", "amount": 30000 }, { "user": "<userId>", "amount": 20000 }] }
```

```json
{ "description": "Rent", "amount": 100000, "splitType": "percentage",
  "participants": [{ "user": "<userId>", "percentage": 60 }, { "user": "<userId>", "percentage": 40 }] }
```

Record a payment (`from` defaults to the logged-in user):

```json
{ "to": "<userId>", "amount": 45000 }
```

`GET /balances` returns `{ "balances": [{ "user": { "id", "name", "email" }, "balance": 40000 }] }`, where a positive balance means the person is owed money. `GET /simplify` returns `{ "transfers": [{ "from": {...}, "to": {...}, "amount": 40000 }] }`.

## Getting started

FairShare is not deployed. Run it locally with the steps below.

### Prerequisites

- Node.js 22 or newer (developed and tested on v26.13.1)
- A MongoDB Atlas account (the free M0 cluster is enough) or any MongoDB connection string
- Git

### 1. Clone

```bash
git clone https://github.com/Manasjain84/Fairshare.git
cd Fairshare
```

### 2. Set up MongoDB Atlas

1. Create a free cluster.
2. Under **Database Access**, create a database user with a password (avoid special characters, or URL-encode them).
3. Under **Network Access**, allow your IP address.
4. Copy the connection string (**Connect → Drivers**) and add the database name `fairshare` before the `?`.

### 3. Configure the server

```bash
cd server
npm install
```

Create `server/.env` (see `server/.env.example`):

```
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/fairshare?retryWrites=true&w=majority
JWT_SECRET=<a long random string>
```

You can generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 4. Configure the client

```bash
cd ../client
npm install
```

Create `client/.env` (see `client/.env.example`):

```
VITE_API_URL=http://localhost:5000/api
```

## Running the application

Use two terminals.

```bash
# terminal 1: API on http://localhost:5000
cd server
npm run dev
```

```bash
# terminal 2: web app on http://localhost:5173
cd client
npm run dev
```

Open http://localhost:5173. The server terminal should show `MongoDB connected` and `Server running on port 5000`.

**Try it:** register two users (use a second browser or a private window for the second), create a group as the first user, add the second user by email, add a few expenses with different split types, then open the **Balances** and **Settle up** tabs.

### Scripts

| Where | Command | What it does |
|---|---|---|
| `server` | `npm run dev` | Start the API with nodemon |
| `server` | `npm start` | Start the API with node |
| `server` | `npm test -- --runInBand` | Run all server tests |
| `client` | `npm run dev` | Start the Vite dev server |
| `client` | `npm run lint` | Run ESLint |

## Screenshots

| | |
|---|---|
| **Login and register** | ![Login](docs/screenshots/login.png) |
| **Groups list** | ![Groups](docs/screenshots/groups.png) |
| **Group page: summary and expenses** | ![Group expenses](docs/screenshots/group-expenses.png) |
| **Add expense (equal, exact, percentage)** | ![Add expense](docs/screenshots/add-expense.png) |
| **Balances** | ![Balances](docs/screenshots/balances.png) |
| **Settle up** | ![Settle up](docs/screenshots/settle-up.png) |

## Testing

```bash
cd server
npm test -- --runInBand
```

42 tests in 4 suites:

| Suite | Tests | Covers |
|---|---|---|
| `splitService.test.js` | 15 | Equal, exact and percentage splits, rounding, invalid input |
| `balanceService.test.js` | 12 | Balances, settlements, debt simplification, randomized checks |
| `expenseRoutes.test.js` | 8 | Expense creation: payer default, split types, auth, ids, membership, malformed input, nothing saved on rejection |
| `ledgerRoutes.test.js` | 7 | Balances, simplify, expense list, settlements, delete permissions |

The two route suites hit the real API through Supertest and a real database, so they need `MONGO_URI` in `server/.env`. They connect to a dedicated `fairshare_test` database, refuse to run if the connected database has a different name, and drop it when finished. Your real `fairshare` data is not touched.

The frontend was tested manually, and `npm run lint` passes in `client/`.

### Bugs found and fixed

- Creating an expense for a group that does not exist now returns 404 even with an empty body, because the group is loaded before the body is validated (covered by a test).
- The error handler returned 500 for Mongoose validation, bad-id and duplicate-key errors; they now return 400, 400 and 409.
- The test cleanup dropped the connected database without checking its name in one test file; both files now guard it.
- The React Hooks lint rule rejected state updates made directly inside effects in three files; data loading was restructured and lint passes.

## AI development experience

I used the **Code0 (CodeZero) VS Code extension** with **GitHub Copilot CLI** as its coding agent. The full record, with screenshots and the places where each claim can be checked, is in [`docs/code0-log.md`](docs/code0-log.md).

**How I worked with it:** I asked for a plan or a review first, read it before approving anything, let the agent work on its own branch, then read the diff, ran the tests and exercised the behaviour before merging. I treated its output as a draft to verify.

### Tasks where I used Code0

**1. Review of the Mongoose models** (database integration, validation)
- *How it helped:* I asked it to review the four models for gaps that could produce wrong balances, and used its findings as a checklist of questions to settle against the code.
- *What I verified:* I decided each point against the code and the data model, with reasons (for example, no transactions, because balances are computed and each write is a single document).
- *Outcome:* tighter Group, Expense and Settlement validation, and error-handler mappings for validation (400), bad ids (400) and duplicate keys (409).

**2. Planning and building the expense endpoint** (API creation)
- *How it helped:* it planned and implemented `POST /api/groups/:id/expenses` and 8 endpoint tests on the branch `code0/c-users-manas-code0-plans-group-expense-endpoint` (commit `d4f42b3`).
- *What I verified:* I read the controller and the route order, confirmed membership is checked before splits are built and before anything is saved, ran the tests, and used a read-only audit to confirm the behaviour.
- *Outcome:* the endpoint is merged with its tests; a missing group returns 404 whatever the body contains.

**3. Tests for the ledger endpoints** (testing)
- *How it helped:* it wrote `ledgerRoutes.test.js` (7 tests) for balances, simplify, settlements, expense list and delete permissions (commit `3fdf34e`).
- *What I verified:* I compared each test with how the controller behaves and ran the full suite. I also made sure that every database drop in the route tests is guarded by the database name.
- *Outcome:* 7 ledger tests merged, 42 tests passing in total.

**4. Understanding the architecture: Code Graph and Feature Mapping** (application understanding)
- *How it helped:* the Code Graph showed the layering (routes → controllers → services and models), and Feature Mapping detected the API with 15 routes.
- *What I verified:* I counted the routes in the source myself and the number matches.
- *Outcome:* a check that the structure matches my design, and the architecture image below.

![Code Graph](docs/screenshots/code-graph.png)

### Verification audit

After writing the log I had GitHub Copilot audit the repository read-only and check each claim against the code, the git history and a test run (`docs/audit-report.md`). It found an unguarded database drop in one test file, an unused variable, a leftover template asset and three client lint errors. It also showed that parts of my draft log could not be verified by anyone else, so I removed them. The fixes are in the git history.

### AI use outside Code0

The rest of the project (split and balance services, auth, group routes, ledger controller and the React frontend) I wrote with help from a general-purpose AI chat assistant (Claude), which I also used to help evaluate Code0's output. In every case I ran the code, the tests and the app myself, and I can explain each part.

## Known limitations

- **Single currency:** amounts are in rupees only.
- **Simplified, not minimal, settlements:** the greedy method gives at most n−1 payments and is not guaranteed to be the minimum.
- **No editing:** expenses can be deleted and re-created but not edited, and recorded payments cannot be deleted.
- **Groups:** there is no way to remove a member or delete a group, and members must already have an account to be added.
- **Expense date:** it is always the time the expense was entered.
- **Lists are not paginated:** all expenses and payments of a group are loaded at once.
- **Authentication:** there is no rate limiting on login, no refresh tokens, and a token cannot be revoked before it expires (7 days). The token is kept in `localStorage`, which scripts on the page can read.
- **CORS:** the API currently accepts requests from any origin.
- **Concurrency:** simultaneous edits are last-write-wins. Group membership changes made at the same moment as an expense are not coordinated.
- **Tests:** the API tests need a reachable MongoDB because the in-memory MongoDB server did not work in my environment, and there are no automated frontend tests.
- **Payments:** FairShare only records payments. It does not move money.

## Author

Manas Jain · [github.com/Manasjain84](https://github.com/Manasjain84)