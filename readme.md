# BaatCheet

**A Full-Stack Social Networking Platform**

BaatCheet is a full-stack social networking application that enables users to discover people, build connections, and communicate through real-time messaging. The platform includes profile management, connection requests, AI-powered assistance, and premium membership functionality.

The application is deployed on AWS EC2 with a production-oriented infrastructure setup using Nginx, PM2, HTTPS, and WebSocket proxying.

**Live Application:** https://baatcheet.duckdns.org/

---

## Features

- **Authentication and Authorization:** Secure JWT-based authentication using HTTP-only cookies.
- **Profile Management:** Create and manage user profiles.
- **User Discovery:** Browse profiles and discover potential connections.
- **Smart Matching:** Find relevant users through the platform's matching functionality.
- **Connection Management:** Send, receive, accept, and manage connection requests.
- **Real-Time Messaging:** Instant communication using Socket.IO.
- **AI Assistant:** Gemini API integration for AI-powered assistance.
- **Premium Memberships:** Silver and Gold membership plans.
- **Payment Integration:** Stripe integration with webhook handling and payment status management.

## Technology Stack

### Frontend
- React.js
- Vite
- Redux Toolkit
- Tailwind CSS
- DaisyUI
- Axios
- Socket.IO Client

### Backend
- Node.js
- Express.js
- MongoDB Atlas
- Socket.IO
- JSON Web Tokens (JWT)
- Stripe API
- Google Gemini API

### Infrastructure and Deployment
- AWS EC2 (Ubuntu)
- Nginx
- PM2
- Let's Encrypt (Certbot)
- HTTPS
- WebSocket reverse proxy configuration

## System Architecture

The application follows a client-server architecture with Nginx acting as the reverse proxy between the client and the Node.js backend.

```text
                 User / Browser
                       |
                       | HTTPS
                       |
                 Nginx Reverse Proxy
                       |
              +--------+--------+
              |                 |
          Frontend           Backend
       Static Build        Node.js / Express
       /var/www/html        Port 7777
                                |
                    +-----------+-----------+
                    |           |           |
                 MongoDB     Socket.IO    External APIs
                  Atlas      WebSocket    Stripe / Gemini
                                |
                         PM2 Process Manager
```

### Request Handling

- Nginx serves the production frontend build.
- API requests under `/api` are forwarded to the Node.js backend on port `7777`.
- Socket.IO connections are proxied through Nginx with WebSocket upgrade headers.
- PM2 manages the backend process and supports automatic restarts.
- MongoDB Atlas provides persistent data storage.
- HTTPS is configured using Let's Encrypt SSL certificates.

## Payment Architecture

The platform uses Stripe to handle premium membership payments.

- Silver and Gold membership plans.
- Stripe Checkout integration.
- Webhook endpoint for handling payment events.
- Backend-side payment event processing.
- Membership status updates based on payment outcomes.

## AI Integration

Google Gemini API is integrated into the backend to provide AI-assisted interactions within the application.

## Deployment

BaatCheet is deployed on an AWS EC2 Ubuntu instance.

| Component | Configuration |
|---|---|
| Cloud hosting | AWS EC2 |
| Operating system | Ubuntu |
| Web server | Nginx |
| Frontend hosting | Static production build |
| Backend runtime | Node.js |
| Backend process management | PM2 |
| Backend port | 7777 |
| Database | MongoDB Atlas |
| SSL | Let's Encrypt |
| Real-time communication | Socket.IO over WebSocket |

## Author

**Mahesh Gite**

B.E. Computer Engineering

