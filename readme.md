# DevConnect

DevConnect is a developer networking app with a collaboration board and real-time chat. Developers can find people with shared skills, connect one-to-one, or recruit a team for a project, study session, or open-source contribution. When a post author accepts an applicant, DevConnect adds them to the team’s group chat.

[Live app](https://devconnect-webapp.duckdns.org) · [Tech stack](#tech-stack) · [Features](#how-devconnect-works) · [Architecture](#system-architecture) · [Data model](#data-model) · [Local setup](#run-locally) · [API reference](#api-reference) · [Deployment](./DEPLOYMENT.md)

## Tech stack

DevConnect uses the **MERN stack** (MongoDB, Express, React, and Node.js). Express handles HTTP requests, while Socket.IO delivers chat messages and presence updates.

| Layer | Technologies | Role in DevConnect |
| --- | --- | --- |
| Frontend | JavaScript, React 19, React Router 7, Vite 7 | Render the single-page app, route between screens, and build the production bundle. |
| Client state and HTTP | Redux Toolkit, React Redux, Axios | Share the signed-in user, feed, connections, and requests across screens and call the backend API. |
| UI | Tailwind CSS 4, daisyUI 5, Framer Motion, Lucide React, React Icons, React Hot Toast | Style profile cards and forms, animate interactions, and display feedback. |
| Backend | Node.js, Express 5, dotenv | Serve the REST API, load environment settings, and handle Stripe webhooks. |
| Database | MongoDB, Mongoose 9 | Store application data and coordinate updates across posts, applications, and groups. Production uses MongoDB Atlas. |
| Authentication | bcrypt, JSON Web Tokens, cookie-parser, cors | Hash passwords and authenticate requests with an HTTP-only cookie. The API accepts credentialed requests from the configured frontend origin. |
| Real-time messaging | Socket.IO 4, Socket.IO Client 4 | Connect users to chat rooms, broadcast saved messages, and track presence. |
| File storage | Amazon S3, AWS SDK for JavaScript v3, Multer, multer-s3 | Stream profile photo uploads to S3 and store the object URL on the profile. |
| Payments and AI | Stripe Checkout, Stripe webhooks, Google Gemini | Process memberships and power the in-app help assistant. |
| Hosting | AWS EC2, Elastic IP, DuckDNS, Nginx, PM2, Let’s Encrypt | Resolve the public domain, serve the frontend over HTTPS, proxy API and socket traffic, and keep the backend running. |

Package versions and scripts are defined in the [frontend manifest](./frontend/package.json) and [backend manifest](./backend/package.json).

## How DevConnect works

| In the app | What happens |
| --- | --- |
| **Feed, Search, and Smart Matches** | The feed shows developers you haven’t interacted with, ordered by membership tier and then newest profile. Search finds people by name. Smart Matches ranks people by shared skills, counting each distinct skill once across both profiles. |
| **Connections and direct chat** | Send interest from a profile card. The recipient can accept or reject the request. Accepted connections appear in each other’s connection lists and can open a conversation with message history and live presence. |
| **Collaboration board** | Publish a team opening, study group, interview prep session, mentorship opportunity, or open-source project. Filter open posts by type, skill, or title. Authors review applicants in My Board, where applicants can also track or withdraw pending applications. |
| **Groups** | Create a group from accepted connections, or form one by accepting board applicants. Groups support up to 20 members, including the creator. Members can load earlier messages and see new messages as they arrive. |
| **Profiles and memberships** | Add skills, a bio, and a profile photo. Silver and Gold memberships affect feed placement and active board post limits. Free accounts can have 3 active posts, Silver accounts 10, and Gold accounts have no active-post cap. |
| **In-app help** | The Gemini assistant answers questions about DevConnect features and memberships. |

## System architecture

The React client and Node.js backend live in separate directories. In the documented AWS deployment, DuckDNS points to an EC2 Elastic IP. Nginx serves the Vite build over HTTPS and forwards both HTTP API calls and Socket.IO connections to the same Node.js server.

```mermaid
flowchart TD
    Web["Browser · React + Redux Toolkit"]
    subgraph Host["AWS EC2"]
        Proxy["Nginx · HTTPS"]
        Static["Static frontend build"]
        Server["Node.js · managed by PM2"]
        REST["Express routes"]
        Socket["Socket.IO rooms"]
        Proxy -->|"Page or asset"| Static
        Proxy -->|"/api prefix removed"| Server
        Server --> REST
        Server --> Socket
    end
    Web <--> Proxy
    REST <--> DB[("MongoDB Atlas")]
    Socket <-->|"History writes and membership checks"| DB
    REST -->|"Profile photos"| S3["Amazon S3"]
    REST <-->|"Assistant questions"| AI["Google Gemini"]
    REST -->|"Checkout session"| Pay["Stripe"]
    Pay -->|"Signed webhook"| Proxy
```

- **A signed-in request.** The browser calls `/api/profile/view`. Nginx forwards `/profile/view` to Express, which verifies the JWT in the HTTP-only cookie and loads the user from MongoDB. The socket handshake uses the same cookie.
- **A chat session.** The client reads saved history over HTTP and receives new messages over Socket.IO. Direct chats embed messages in a `Chat` document. Each group message has its own `GroupMessage` document, so the client can page backward through a conversation. Presence tracks active sockets in server memory, including multiple tabs for one user.
- **A membership purchase.** Express creates a Stripe Checkout session and records the payment. After checkout, Stripe calls `/api/payment/webhook`. The handler verifies the signature on the raw request body, records completion, and sets the user’s membership and expiry.

### How a board post becomes a team

A post has an author, an expiry date, and up to 19 open spots. Each application links one applicant to one post. The author’s decision determines who can join the project group.

```mermaid
flowchart TD
    Open["Author publishes an opening"] --> Pending["Developer applies · pending"]
    Pending -->|"Applicant withdraws"| Withdrawn["Application removed"]
    Pending -->|"Author rejects"| Rejected["Application marked rejected"]
    Pending -->|"Author accepts"| Accepted["Reserve one spot and mark application accepted"]
    Accepted --> Team["Create the group or add the applicant to the existing group"]
    Team --> Chat["Team members can open group chat"]
    Team -->|"Last spot filled"| Closed["Post closes to new applicants"]
```

Acceptance, the spot count, the group update, and any automatic closure commit together in MongoDB. This keeps two simultaneous reviews from assigning the final spot twice. An author can also close a post early. Expired posts drop out of the open board.

## Data model

| Model | What it stores | How it relates to the rest of the app |
| --- | --- | --- |
| `User` | Account, password hash, profile, skills, membership tier and expiry | Other records reference the user as a sender, member, author, applicant, or purchaser. |
| `ConnectionRequest` | Sender, recipient, and request status | An accepted request represents the connection between two developers. |
| `Chat` | Two participants and their direct messages | Each message is embedded in the conversation and references its sender. |
| `Post` | Author, opening type, skills, spots, expiry, and status | Links to the project group once the author accepts an applicant. |
| `PostApplication` | Applicant, post, application message, and review status | A unique index on post and applicant prevents duplicate applications. |
| `Group` | Creator, members and roles, and the latest message preview | A group formed through the board also references its originating post. |
| `GroupMessage` | Group, sender, message text, and timestamp | Separate message documents support paginated group history. |
| `Payment` | Purchaser, Checkout session ID, amount, currency, and payment status | The webhook uses the session ID to find the payment and update the purchaser’s membership. |

## Run locally

Use Node.js 22.12 or later, npm, and a MongoDB deployment that supports transactions. MongoDB Atlas and a local replica set both work. The board and group chat use transactions.

### 1. Configure the backend

Create `backend/.env` with the settings below. The example MongoDB URI assumes a running local replica set named `rs0`. For Atlas, substitute your development database URI.

```dotenv
PORT=7777
FRONTEND_URL=http://localhost:5173
MONGO_STRING=mongodb://localhost:27017/devconnect?replicaSet=rs0
JWT_SECRET=replace_with_a_long_random_secret

# Read at startup by the Stripe client and S3 upload middleware
STRIPE_SECRET_KEY=sk_test_replace_me
AWS_BUCKET_NAME=your-development-bucket
```

A nonempty Stripe key and bucket name let the integrations initialize. To use those features, supply real development settings in the same file.

| Feature | Configuration |
| --- | --- |
| Profile photo uploads | Set `AWS_BUCKET_NAME`, `AWS_REGION`, `AWS_ACCESS_KEY`, and `AWS_SECRET_KEY` for your S3 bucket. The profile endpoint accepts a multipart field named `profilePic` up to 5 MiB. |
| Test payments | Set your Stripe test secret key and `STRIPE_WEBHOOK_SECRET`. Forward `checkout.session.completed` to `http://localhost:7777/payment/webhook` during local testing. |
| AI assistant | Set `GEMINI_API_KEY` for the backend’s Gemini client. |

### 2. Start both services

Run these commands from the repository root in separate terminals.

**Terminal 1 · API**

```bash
cd backend
npm ci
npm start
```

**Terminal 2 · React app**

```bash
cd frontend
npm ci
npm run dev -- --port 5173 --strictPort
```

Open [localhost:5173](http://localhost:5173). The API starts listening after MongoDB connects. Use the hostname `localhost` so the frontend selects the local API and socket addresses.

| Client connection | Local development | Production |
| --- | --- | --- |
| HTTP API example | `http://localhost:7777/feed` | `/api/feed` |
| Socket.IO path | `/socket.io` on port 7777 | `/api/socket.io` on the site origin |

### Build and integration checks

Run `npm --prefix frontend run build` from the repository root to produce `frontend/dist/`.

To exercise group membership, messaging, and board applications, point `backend/.env` at a dedicated development database and run the command below after installing both packages. The test runner starts its own backend on port 7799, creates fixtures, and cleans them up afterward.

```bash
node backend/scripts/dev/groupTest.js
```

## Code map

| Start here | What you’ll find |
| --- | --- |
| [Frontend routes](./frontend/src/App.jsx) and [components](./frontend/src/components/) | React screens for discovery, the board, groups, chat, and memberships. The UI uses Tailwind CSS and DaisyUI. |
| [Frontend utilities](./frontend/src/utils/) | Redux Toolkit state, API base URL, and Socket.IO client setup. |
| [Backend entry point](./backend/src/app.js) | Express middleware, the raw-body Stripe webhook, router registration, and the shared HTTP server. |
| [Routes](./backend/src/routes/) and [middleware](./backend/src/middlewares/) | HTTP handlers, JWT authentication, socket authentication, and file uploads. |
| [Socket handlers](./backend/src/utils/socket.js) and [group service](./backend/src/utils/groupService.js) | Room membership, presence, message delivery, and helpers shared by groups and project posts. |
| [Mongoose models](./backend/src/Models/) | Schemas for users, connections, conversations, groups, posts, applications, and payments. |

## API reference

Paths below are relative to the backend root. For example, the feed is `http://localhost:7777/feed` locally and `/api/feed` in production.

<details>
<summary>Browse HTTP endpoints by feature</summary>

#### Auth

| Method | Endpoint | Description |
|---|---|---|
| POST | `/signup` | Register a new user |
| POST | `/login` | Authenticate and set JWT cookie |
| POST | `/logout` | Clear the auth cookie |

#### Profile

| Method | Endpoint | Description |
|---|---|---|
| GET | `/profile/view` | Get the logged-in user |
| PATCH | `/profile/edit` | Update profile + upload avatar (`profilePic`) |
| PATCH | `/profile/password` | Change password |
| GET | `/profile/targetUser/:id` | View another user's profile |

#### Users / Feed

| Method | Endpoint | Description |
|---|---|---|
| GET | `/feed` | Paginated developer feed |
| GET | `/user/connections` | List connections |
| GET | `/user/requests/recieved` | Incoming connection requests |
| GET | `/user/search` | Search names with the `query` parameter |
| GET | `/user/smart-matches` | Rank developers by shared skills |

#### Connection Requests

| Method | Endpoint | Description |
|---|---|---|
| POST | `/request/send/:status/:touserId` | Send request (`interested` / `ignored`) |
| POST | `/request/review/:status/:requestId` | Use `accept` or `reject`. Pass the sender’s user ID as `:requestId` |

#### Chat

| Method | Endpoint | Description |
|---|---|---|
| GET | `/chat/:targetUserId` | Fetch conversation history |

#### Groups

| Method | Endpoint | Description |
|---|---|---|
| POST | `/group/create` | Create a group |
| GET | `/group/mine` | Groups the user belongs to |
| GET | `/group/:groupId` | Group details |
| PATCH | `/group/:groupId` | Update a group |
| DELETE | `/group/:groupId` | Delete a group |
| POST | `/group/:groupId/members` | Add accepted connections using `memberIds` |
| DELETE | `/group/:groupId/members/:userId` | Remove a member |
| GET | `/group/:groupId/messages` | Page through history with `before` and `limit` |

#### Project Board

| Method | Endpoint | Description |
|---|---|---|
| POST | `/post/create` | Create a project post |
| GET | `/post/list` | List open, unexpired posts. Filter with `type`, `skill`, or `q` |
| GET | `/post/mine` | Posts by the current user |
| GET | `/post/applied` | Posts the user applied to |
| GET | `/post/:postId` | Post details |
| POST | `/post/:postId/close` | Close a post |
| DELETE | `/post/:postId` | Delete a post |
| POST | `/post/:postId/apply` | Apply to a post |
| DELETE | `/post/:postId/apply` | Withdraw a pending application |
| GET | `/post/:postId/applications` | List applications |
| POST | `/post/:postId/applications/:applicationId/accept` | Accept an applicant |
| POST | `/post/:postId/applications/:applicationId/reject` | Reject an applicant |

#### Payments

| Method | Endpoint | Description |
|---|---|---|
| POST | `/payment/create-checkout-session` | Create a Stripe Checkout session |
| POST | `/payment/webhook` | Stripe webhook (raw body, signature-verified) |

#### AI

| Method | Endpoint | Description |
|---|---|---|
| POST | `/ai/chat` | Send a prompt to the Gemini assistant |

</details>

### Socket.IO events

| Action | Client sends | Server emits |
| --- | --- | --- |
| Direct chat | `joinChat`, `sendMessage` | `receiveMessage` |
| Group chat | `joinGroup`, `sendGroupMessage` | `groupJoined`, `receiveGroupMessage`, `groupError`, `removedFromGroup`, `groupDeleted` |
| Presence | `checkOnlineStatus` | `onlineStatus` for a lookup, `userStatusChanged` for live updates |

## Deployment

The deployment guide covers EC2, DNS, HTTPS, the Nginx proxy, PM2, storage permissions, and redeploying the frontend and backend. [Read the deployment guide](./DEPLOYMENT.md).

**Author** · Mahesh Gite, B.E. Computer Engineering
