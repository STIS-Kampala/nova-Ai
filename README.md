# Nova

An online store platform for Egypt, run by talking to an assistant. The owner describes what they
want, the assistant prepares it, and nothing reaches customers until the owner approves.

Arabic first, with English. FastAPI and PostgreSQL behind, Next.js in front.

## Run it

You need Python 3.13 and Node 22. PostgreSQL is optional on your own machine.

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload
```

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The API describes itself at http://localhost:8000/api/docs.

Without `DATABASE_URL` the data goes into a SQLite file. Use PostgreSQL for anything real.
Set `OPENAI_API_KEY` in `backend/.env` to turn the AI on. Without it, everything can still be done
by hand.

## Put it online

[`render.yaml`](render.yaml) sets up everything on [Render](https://render.com): the site, the API, a
PostgreSQL database and a disk for photos. At December 2026 prices that is about $21 a month: $7 for
each of the two services, $6 for the database and under $1 for storage.

1. Create a Render account, connect it to GitHub and give it access to this repository.
2. In the Render dashboard choose **New > Blueprint**, then **Connect** next to this repository.
3. Fill in the two values it asks for:
   - `SIGNUP_CODE`: a code you make up. Only people who know it can create accounts, so strangers
     cannot use up your OpenAI balance. Leave it out only when you want anyone to join.
   - `OPENAI_API_KEY`: your key, starting with `sk-`. To begin without AI, type `none`.
4. Choose **Deploy Blueprint** and wait until all three parts are ready.
5. Open the address shown on the `nova-site` page.

After that:

- Both values can be changed on the **Environment** page of `nova-api`.
- Every change that reaches `main` goes online by itself. The API is away for a few seconds each time.
- For your own domain, add it under **Settings > Custom Domains** of `nova-site`, then set `SITE_URL`
  to its full https address on that service's **Environment** page. Shared links use it.
- Render can bring the database back to any moment in the past 3 days, and the photo disk back to a
  daily copy from the past 7.

## Checks

```bash
cd backend && .venv/bin/ruff check . && .venv/bin/python -m pytest
cd frontend && npm run lint && npm run build
```

Set `TEST_DATABASE_URL` to an **empty** PostgreSQL database to run the tests there. They wipe it.

## Where things are

| Folder | What it holds |
| --- | --- |
| `backend/app/routers` | The API's addresses. Thin: check the input, call a service, answer. |
| `backend/app/services` | The business rules: orders, stock, prices, profit, returns. No AI. |
| `backend/app/ai` | Everything that talks to OpenAI, and the tools the assistant may use. |
| `backend/app/models.py` | The database tables. Change them with an Alembic migration. |
| `frontend/app/[lang]` | One folder per page: `dashboard`, `supplier`, `s` (the shop), `track`. |
| `frontend/components`, `lib` | Shared pieces. Text is written inline: `t("عربي", "English")`. |

## Rules the code keeps

- **The owner decides.** The assistant can edit drafts. Publishing, changing a live price or stock
  and approving a campaign create an approval request instead.
- **Real products only.** Studio photos are always made from an uploaded photo, and each one must be
  approved before customers see it. Specs the AI read or guessed must be confirmed before publishing.
- **Money is exact.** Amounts are stored in piastres. The server works out every price and total.
- **Stock cannot be oversold,** and sending the same checkout twice makes one order.
- **AI costs are capped.** Each merchant has monthly credits (`MONTHLY_AI_CREDITS`) and each store a
  daily limit on customer replies. A failed request gives its credits back.
- **Customer data stays private.** Tracking pages show no name, phone or address, and an owner can
  erase a customer's details.

## What works, and what does not yet

| System | Now | Missing |
| --- | --- | --- |
| Store builder | Name, look, categories, launch plan | |
| Product studio | Six photo styles, posters with exact text | Video |
| Product manager | Page, specs, price with its arithmetic | |
| Marketing | Ad copy, audience, tracked links, cost per order | Launching ads: needs Meta and TikTok business accounts |
| Customer service | Chat in the shop, handed to the owner when needed | Answering inside WhatsApp, Instagram and Facebook |
| Operations | Stock, low-stock alerts, reorder advice | |
| Delivery | Fees by governorate, waybill, statuses, returns | Booking couriers: needs an account with one |
| Payments | Cash on delivery, transfers confirmed by hand | Cards and wallets: needs a contract with a licensed gateway |
| Analyst | Profit, refusals, reasons for change, 30-day forecast | Seasons such as Ramadan |
| Suppliers | Search, quotes, import as a draft | Payment between merchant and supplier |

## Before real customers

- **AI is not proven yet.** The tests use a stand-in for OpenAI. Try it with a working key, and look
  closely at whether studio photos keep the product exactly as it is.
- **Have a lawyer check** the return periods (14 days for any reason, 30 if faulty), the goods that
  are excluded, distance-selling duties, and Egypt's data protection law.
- **Starting costs are guesses.** Courier cost, refusal rate and margin in Settings are placeholders.
- **Set a monthly budget in your OpenAI account.** The credits here limit each merchant, not the total.
- **Anywhere but Render,** serve the site over https, and set `SECURE_COOKIES=true` for the backend
  and `SITE_URL` for the frontend.
- **Photos are on the server's disk.** S3-type storage comes before a second server.
- **Run one backend process.** The login limit is counted in memory, and background photo jobs stop
  if the server restarts. Redis and a job queue come before a second process.
- **There is no password reset or email** yet.
