# 🚀 DevConnect — Developer Networking & Collaboration Platform

**Connect with developers. Build teams. Collaborate on projects.**

DevConnect is a full-stack developer networking platform that helps developers discover like-minded people, build connections, communicate in real time, and collaborate on projects.

Beyond traditional developer networking, DevConnect introduces a **Collaboration Board** where users can publish opportunities, find teammates, and build project teams. When an author accepts an applicant, the platform automatically adds them to the team's group chat.

🌐 **Live Application:** [devconnect-webapp.duckdns.org](https://devconnect-webapp.duckdns.org)

---

## ✨ Key Features

### 👨‍💻 Developer Networking

- Discover developers through a personalized feed.
- Search developers by name.
- Send and manage connection requests.
- View profiles, skills, and professional information.
- Get **Smart Matches** based on shared technical skills.

### 💬 Real-Time Communication

- One-to-one messaging between connected developers.
- Real-time message delivery using Socket.IO.
- Online/offline presence tracking.
- Persistent chat history.
- Group conversations with message pagination.

### 🤝 Collaboration Board

- Publish opportunities for projects, study groups, mentorship, and interview preparation.
- Discover opportunities based on title, type, and required skills.
- Apply to opportunities with a personalized message.
- Track or withdraw pending applications.
- Accept or reject applicants.
- Automatically create a team or add accepted applicants to an existing group.
- Automatically close posts when all available positions are filled.

### 👥 Team Management

- Create groups with existing connections.
- Build teams directly from collaboration posts.
- Manage group members and roles.
- Support up to 20 members per group.
- Dedicated group conversations with persistent message history.

### 💎 Membership System

- Free, Silver, and Gold membership plans.
- Membership-based developer feed prioritization.
- Different active collaboration post limits.

| Membership | Active Post Limit |
| ---------- | ----------------: |
| Free       |                 3 |
| Silver     |                10 |
| Gold       |         Unlimited |

### 🤖 AI-Powered Assistant

- Integrated Google Gemini AI assistant.
- Helps users understand platform features and memberships.

### 💳 Payment Integration

- Stripe Checkout for membership purchases.
- Secure webhook signature verification.
- Payment status tracking.
- Automatic membership activation and expiry management.

### 🔐 Authentication & Security

- Password hashing using bcrypt.
- JWT-based authentication.
- HTTP-only authentication cookies.
- Protected API routes.
- Credential-based CORS configuration.

### ☁️ Cloud File Storage

- Profile photo uploads using Multer.
- Image storage on Amazon S3.
- AWS SDK for JavaScript v3 integration.

---

## 🛠️ Technology Stack

DevConnect follows the **MERN architecture**, extended with real-time communication, cloud storage, AI integration, and payment processing.

| Layer            | Technologies                       |
| ---------------- | ---------------------------------- |
| Frontend         | React 19, JavaScript, Vite 7       |
| Routing          | React Router 7                     |
| State Management | Redux Toolkit, React Redux         |
| HTTP Client      | Axios                              |
| UI & Styling     | Tailwind CSS 4, DaisyUI 5          |
| Animations       | Framer Motion                      |
| Backend          | Node.js, Express 5                 |
| Database         | MongoDB, Mongoose 9                |
| Authentication   | JWT, bcrypt, cookie-parser         |
| Real-Time        | Socket.IO 4                        |
| File Storage     | Amazon S3, Multer, AWS SDK v3      |
| Payments         | Stripe Checkout, Stripe Webhooks   |
| AI Integration   | Google Gemini                      |
| Deployment       | AWS EC2, Nginx, PM2                |
| DNS & SSL        | DuckDNS, Elastic IP, Let's Encrypt |

---

## 🏗️ System Architecture

DevConnect uses a separate React frontend and Node.js backend.

The frontend is served as a production build through Nginx. Nginx also acts as a reverse proxy, forwarding API requests and Socket.IO connections to the Express server running under PM2.

MongoDB Atlas handles persistent application data, while Amazon S3 stores profile images.

```mermaid
flowchart TD
    A["User / Browser"] --> B["React Frontend"]
    B --> C["Nginx Reverse Proxy"]

    subgraph AWS["AWS EC2 Instance"]
        C --> D["Static Frontend Build"]
        C --> E["Node.js + Express Backend"]
        E --> F["REST API"]
        E --> G["Socket.IO Server"]
        H["PM2 Process Manager"] -.-> E
    end

    F <--> I[("MongoDB Atlas")]
    G <--> I

    F --> J["Amazon S3"]
    F <--> K["Google Gemini AI"]
    F --> L["Stripe Checkout"]
    L --> M["Stripe Webhook"]
    M --> E
```

### Request Flow

1. The user interacts with the React frontend.
2. Axios sends HTTP requests to the backend through Nginx.
3. Express handles API requests and verifies authentication.
4. Mongoose communicates with MongoDB Atlas.
5. Socket.IO handles real-time messaging and presence.
6. External integrations handle payments, AI assistance, and file storage.

---

## 🔄 Collaboration Board — Application to Team Workflow

One of the core functionalities of DevConnect is converting collaboration opportunities into actual development teams.

```mermaid
flowchart TD
    A["Author Creates Post"] --> B["Developer Applies"]
    B --> C{"Author Reviews Application"}

    C -->|Reject| D["Application Rejected"]
    C -->|Accept| E["Reserve Available Spot"]

    E --> F["Create or Update Team Group"]
    F --> G["Add Applicant to Group Chat"]
    G --> H["Team Collaboration Begins"]

    E --> I{"All Spots Filled?"}
    I -->|Yes| J["Automatically Close Post"]
    I -->|No| K["Keep Post Open"]
```

**Important implementation detail:** Application acceptance, spot reservation, group membership updates, and automatic post closure are handled together using MongoDB transactions. This prevents multiple simultaneous acceptances from assigning the final available position twice.

---

## 🗄️ Database Design

DevConnect uses MongoDB with Mongoose to manage its application data.

| Model               | Responsibility                                                |
| ------------------- | ------------------------------------------------------------- |
| `User`              | User accounts, profiles, skills, and membership information.  |
| `ConnectionRequest` | Connection requests and their statuses.                       |
| `Chat`              | One-to-one conversations and embedded messages.               |
| `Post`              | Collaboration opportunities and available positions.          |
| `PostApplication`   | Applications submitted by developers.                         |
| `Group`             | Team information, members, roles, and latest message preview. |
| `GroupMessage`      | Individual group messages and timestamps.                     |
| `Payment`           | Stripe payment details and membership transactions.           |

**Database highlights:**

- Unique compound index prevents duplicate applications to the same post.
- MongoDB transactions maintain consistency during team formation.
- Separate group message documents support paginated chat history.
- Direct messages are embedded within their respective chat documents.

---

## 📂 Project Structure

```text
DevConnect/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── utils/
│   │   └── App.jsx
│   ├── package.json
│   └── ...
│
├── backend/
│   ├── src/
│   │   ├── Models/
│   │   ├── routes/
│   │   ├── middlewares/
│   │   ├── utils/
│   │   └── app.js
│   ├── scripts/
│   │   └── dev/
│   ├── package.json
│   └── ...
│
├── DEPLOYMENT.md
└── README.md
```

---

## ⚙️ Run Locally

### Prerequisites

Make sure you have:

- Node.js 22.12 or later
- npm
- MongoDB Atlas or a local MongoDB replica set
- Git

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd DevConnect
```

### 2. Configure Backend Environment

Create a `.env` file inside the `backend` directory.

```env
PORT=7777
FRONTEND_URL=http://localhost:5173

MONGO_STRING=mongodb://localhost:27017/devconnect?replicaSet=rs0

JWT_SECRET=your_long_random_secret

STRIPE_SECRET_KEY=sk_test_replace_me
AWS_BUCKET_NAME=your-development-bucket
```

Configure additional environment variables when using the integrations:

| Variable                | Purpose                     |
| ----------------------- | --------------------------- |
| `AWS_REGION`            | AWS S3 region               |
| `AWS_ACCESS_KEY`        | AWS access key              |
| `AWS_SECRET_KEY`        | AWS secret key              |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook verification |
| `GEMINI_API_KEY`        | Google Gemini API access    |

Use your own development credentials. Never commit `.env` files or expose secret keys.

### 3. Start the Backend

Open a terminal:

```bash
cd backend
npm ci
npm start
```

The backend starts on port `7777` after establishing a database connection.

### 4. Start the Frontend

Open another terminal:

```bash
cd frontend
npm ci
npm run dev -- --port 5173 --strictPort
```

Open the application:

[**http://localhost:5173**](http://localhost:5173)

### 5. Production Build

To generate the optimized frontend build:

```bash
npm --prefix frontend run build
```

The production files are generated inside:

```text
frontend/dist/
```

---

## 🔌 API Reference

All API endpoints below are relative to the backend root.

In local development, the backend runs on port `7777`. In production, Nginx exposes the API under the `/api` prefix.

\<details> \<summary>\<strong>Authentication APIs\</strong>\</summary>

| Method | Endpoint  | Description                     |
| ------ | --------- | ------------------------------- |
| POST   | `/signup` | Register a user                 |
| POST   | `/login`  | Authenticate and set JWT cookie |
| POST   | `/logout` | Clear authentication cookie     |

\</details>

\<details> \<summary>\<strong>Profile APIs\</strong>\</summary>

| Method | Endpoint                  | Description                      |
| ------ | ------------------------- | -------------------------------- |
| GET    | `/profile/view`           | Get logged-in user               |
| PATCH  | `/profile/edit`           | Update profile and upload photo  |
| PATCH  | `/profile/password`       | Change password                  |
| GET    | `/profile/targetUser/:id` | View another developer's profile |

\</details>

\<details> \<summary>\<strong>Users & Connection APIs\</strong>\</summary>

| Method | Endpoint                             | Description                      |
| ------ | ------------------------------------ | -------------------------------- |
| GET    | `/feed`                              | Get developer feed               |
| GET    | `/user/connections`                  | List connections                 |
| GET    | `/user/requests/recieved`            | Get incoming requests            |
| GET    | `/user/search`                       | Search developers                |
| GET    | `/user/smart-matches`                | Find developers by shared skills |
| POST   | `/request/send/:status/:touserId`    | Send connection request          |
| POST   | `/request/review/:status/:requestId` | Accept or reject request         |

\</details>

\<details> \<summary>\<strong>Chat & Group APIs\</strong>\</summary>

| Method | Endpoint                          | Description             |
| ------ | --------------------------------- | ----------------------- |
| GET    | `/chat/:targetUserId`             | Get direct chat history |
| POST   | `/group/create`                   | Create a group          |
| GET    | `/group/mine`                     | List user's groups      |
| GET    | `/group/:groupId`                 | Get group details       |
| PATCH  | `/group/:groupId`                 | Update group            |
| DELETE | `/group/:groupId`                 | Delete group            |
| POST   | `/group/:groupId/members`         | Add members             |
| DELETE | `/group/:groupId/members/:userId` | Remove member           |
| GET    | `/group/:groupId/messages`        | Get paginated messages  |

\</details>

\<details> \<summary>\<strong>Collaboration Board APIs\</strong>\</summary>

| Method | Endpoint                                           | Description             |
| ------ | -------------------------------------------------- | ----------------------- |
| POST   | `/post/create`                                     | Create opportunity      |
| GET    | `/post/list`                                       | List open opportunities |
| GET    | `/post/mine`                                       | Get created posts       |
| GET    | `/post/applied`                                    | Get applied posts       |
| GET    | `/post/:postId`                                    | Get post details        |
| POST   | `/post/:postId/close`                              | Close a post            |
| DELETE | `/post/:postId`                                    | Delete a post           |
| POST   | `/post/:postId/apply`                              | Apply to a post         |
| DELETE | `/post/:postId/apply`                              | Withdraw application    |
| GET    | `/post/:postId/applications`                       | View applications       |
| POST   | `/post/:postId/applications/:applicationId/accept` | Accept applicant        |
| POST   | `/post/:postId/applications/:applicationId/reject` | Reject applicant        |

\</details>

\<details> \<summary>\<strong>Payment & AI APIs\</strong>\</summary>

| Method | Endpoint                           | Description                       |
| ------ | ---------------------------------- | --------------------------------- |
| POST   | `/payment/create-checkout-session` | Create Stripe Checkout session    |
| POST   | `/payment/webhook`                 | Handle Stripe webhook             |
| POST   | `/ai/chat`                         | Communicate with Gemini assistant |

\</details>

### Socket.IO Events

| Functionality | Client Events                   | Server Events                                                                          |
| ------------- | ------------------------------- | -------------------------------------------------------------------------------------- |
| Direct Chat   | `joinChat`, `sendMessage`       | `receiveMessage`                                                                       |
| Group Chat    | `joinGroup`, `sendGroupMessage` | `groupJoined`, `receiveGroupMessage`, `groupError`, `removedFromGroup`, `groupDeleted` |
| Presence      | `checkOnlineStatus`             | `onlineStatus`, `userStatusChanged`                                                    |

---

## 🚀 Deployment

DevConnect is deployed using AWS EC2 with a production-oriented deployment setup.

| Component     | Responsibility                                                |
| ------------- | ------------------------------------------------------------- |
| AWS EC2       | Hosts the application                                         |
| Elastic IP    | Provides a stable public IP                                   |
| DuckDNS       | Maps the domain to the server                                 |
| Nginx         | Serves frontend and reverse-proxies API and Socket.IO traffic |
| PM2           | Manages the backend process                                   |
| Let's Encrypt | Provides HTTPS certificates                                   |
| MongoDB Atlas | Managed database                                              |
| Amazon S3     | Profile image storage                                         |

For complete deployment instructions, including server setup, Nginx configuration, SSL, PM2, and redeployment:

📖 [**Read DEPLOYMENT.md**](./DEPLOYMENT.md)

---

## 🧪 Integration Testing

DevConnect includes a development integration test for collaboration board applications, group membership, and messaging.

Run it using:

```bash
node backend/scripts/dev/groupTest.js
```

Use a dedicated development database because the test creates and cleans up database fixtures.

---

## 👨‍💻 Author

**Mahesh Gite**

B.E. Computer Engineering

- GitHub: [Mahesh-Gite-28](https://github.com/Mahesh-Gite-28)

---

\<p align="center">
&#x20; \<strong>DevConnect — Discover Developers. Build Teams. Create Together.\</strong>
\</p>
