# Running Daxter Locally

## Prerequisites

- Node.js (v18 or later)
- npm
- Access to the Azure Storage account and Entra External ID tenant configured in the `.env` files

## Environment Configuration

Three `.env` files must be present with valid credentials:

### `server/.env`

| Variable | Description |
|---|---|
| `TENANT_IDENTIFIER` | Entra External ID tenant ID |
| `CLIENT_IDENTIFIER` | Application (client) ID registered in Entra |
| `CLIENT_SECRET` | Application client secret for the on-behalf-of flow |
| `STORAGE_CONNECTION_STRING` | Azure Blob Storage connection string |

### `client/.env`

| Variable | Description |
|---|---|
| `VITE_TENANT_IDENTIFIER` | Entra External ID tenant ID |
| `VITE_TENANT_SUBDOMAIN` | Tenant subdomain (e.g., `daxter`) |
| `VITE_CLIENT_IDENTIFIER` | Application (client) ID registered in Entra |
| `VITE_API_SCOPE` | API scope for MSAL token acquisition (e.g., `api://{clientId}/access_as_user`) |

### `test/.env`

| Variable | Description |
|---|---|
| `TENANT_IDENTIFIER` | Entra External ID tenant ID |
| `CLIENT_IDENTIFIER` | Application (client) ID |
| `STORAGE_CONNECTION_STRING` | Azure Blob Storage connection string (test storage account) |

## Installing Dependencies

From the `administration` directory, install dependencies for both the server and client:

```bash
cd server
npm install

cd ../client
npm install
```

## Starting the Server (BFF)

From the `server` directory:

```bash
npm start
```

The server starts on port 3000 by default. Override the port by setting the `PORT` environment variable.

The health check endpoint is available at `http://localhost:3000/api/health`.

## Starting the Client (SPA)

From the `client` directory:

```bash
npm run dev
```

Vite starts a development server (typically on port 5173). The SPA proxies API requests to the BFF on port 3000.

Open the URL shown in the Vite output (e.g., `http://localhost:5173`) in a browser.

## Running Both Together

Open two terminal windows:

**Terminal 1 (Server):**
```bash
cd administration/server
npm start
```

**Terminal 2 (Client):**
```bash
cd administration/client
npm run dev
```

## Building the Client for Production

From the `client` directory:

```bash
npm run build
```

This compiles TypeScript and builds the Vite output into `client/dist/`. When the server runs with `NODE_ENV=production`, it serves the SPA static files from `client/dist/` and handles client-side routing via a catch-all route.

To run in production mode:

```bash
cd server
NODE_ENV=production npm start
```

The application is then available at `http://localhost:3000`.

## Running Tests

From the `server` directory:

```bash
npm test
```

Tests require valid Azure Storage and Entra External ID credentials in `test/.env`. Tests interact with real Azure services and clean up after themselves.

## Linting and Formatting (Client)

From the `client` directory:

```bash
npm run lint
npm run format
npm run typecheck
```
