# Between Pages — Digital Bookshelf

A responsive personal reading tracker with per-user book collections, JWT authentication, Google Books discovery, reviews, reading progress, and an annual reading challenge.

## Project layout

- `client/` — React, Vite, Tailwind CSS, and React Router frontend.
- `server/` — Express API, Mongoose models, JWT authentication, and REST routes.

## Requirements

- Node.js 20.19+ (Vite 8 requirement) and npm.
- MongoDB Atlas, or a local MongoDB server.

## Configure MongoDB and the API

1. For **MongoDB Atlas**, create a free cluster, create a database user, and allow your development IP under **Network Access**. Copy the cluster connection string and replace the username, password, and database name. URL-encode special characters in the database password.
2. For **local MongoDB**, start the MongoDB service and use `mongodb://127.0.0.1:27017/digital-bookshelf`.
3. Copy `server/.env.example` to `server/.env`, then set:

   ```dotenv
   MONGO_URI=mongodb+srv://<user>:<password>@<cluster-host>/digital-bookshelf?retryWrites=true&w=majority
   JWT_SECRET=<a-long-random-secret>
   PORT=5000
   CLIENT_ORIGIN=http://localhost:5173
   ```

   For a local database, replace `MONGO_URI` with the local URI above. Generate a secret in PowerShell with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```

   Never commit `server/.env`. The checked-in `.env.example` contains placeholders only.

## Install and run

From the project root:

```powershell
npm install
npm --prefix server install
npm run dev:all
```

The app runs at `http://localhost:5173`; the API runs at `http://localhost:5000`. `dev:all` starts both processes and stops them together. You can also start them separately with `npm run dev` and `npm --prefix server run dev` in two terminals.

To build and lint the frontend:

```powershell
npm run build
npm run lint
```

The Discover page helps readers find a starting point by browsing genres, searching the collection, or choosing a surprise recommendation. The supplied full-text datasets add verified Project Gutenberg classics in English, including *War and Peace*, *A Christmas Carol*, *Romeo and Juliet*, and *The Complete Works of William Shakespeare*, as well as the scanned Kannada edition of *Kavirajamarga*. The Kannada scan is displayed page by page in the in-app reader with attribution to the Government of Karnataka and its CC BY-SA 3.0 source. *Rework* is listed as an OverDrive/Libby library e-book; availability depends on a participating library, and reading takes place through that service rather than the in-app reader. Dataset entries without a verified legitimate free full-text source or an authorized library lending listing are not presented as free books. Books can be added directly to the want-to-read shelf. Selectable text editions support saved quote highlights and notes; all in-app editions support page navigation and estimated screen-page progress. The reader also offers paper, sepia, and night themes, adjustable text size for text editions, and minimize and maximize controls. Search queries use Project Gutenberg and Google Books, showing verified free full-text editions alongside matching curated library listings. Project Gutenberg results can be added to a shelf and opened in the in-app reader. To use a non-default API URL, add `client/.env` with `VITE_API_URL=http://localhost:5000/api`.
