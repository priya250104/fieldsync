
# FieldSync – Offline-First Field Operations & Inspection Management Platform

FieldSync is a full-stack web application designed to manage field operations and inspection activities efficiently. It provides secure authentication, inspection management, offline data storage, and automatic synchronization with a backend server when internet connectivity is restored.

The application is designed to support field workers who may need to continue working in areas with unstable or limited internet connectivity.

---

## Project Overview

FieldSync helps users create, manage, track, and synchronize field inspection records through a centralized workspace.

It uses IndexedDB to store inspection data locally and a synchronization queue to manage pending operations. When the internet connection becomes available, the application synchronizes pending changes with the backend API.

---

## Key Features

### 1. Authentication & Security
- User registration and login.
- JWT-based authentication.
- Protected backend API routes.
- User-specific inspection data.
- Secure session handling.

### 2. Dashboard
- Overview of field inspection activities.
- Inspection statistics.
- Task status monitoring.
- Connection status indicator.

### 3. Inspection Management
- Create new inspections.
- View inspection records.
- Update existing inspections.
- Delete inspections.
- Manage task priority and status.

### 4. Offline-First Functionality
- Store inspection records using IndexedDB.
- Access locally stored data without internet.
- Maintain a synchronization queue.
- Preserve pending operations until synchronization succeeds.

### 5. Automatic Data Synchronization
- Synchronize pending operations with the backend.
- Process create, update, and delete operations.
- Automatically attempt synchronization when connectivity returns.
- Track pending synchronization operations.

### 6. Sync Center
- Monitor synchronization activities.
- View pending operations.
- Check internet connectivity.
- Manage synchronization.

### 7. Profile Management
- Display account information.
- View inspection statistics.
- Monitor pending synchronization count.
- Check backend connection status.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Node.js, Express.js |
| Authentication | JSON Web Token (JWT) |
| Database | IndexedDB |
| Backend Storage | JSON File Storage |
| API | REST API |
| Offline Support | IndexedDB, Service Worker |
| Development Tools | VS Code, npm, Git, GitHub |

---

## Project Architecture

```text
FieldSync/
│
├── backend/
│   ├── middleware/
│   │   └── authMiddleware.js
│   │
│   ├── routes/
│   │   └── authRoutes.js
│   │
│   ├── data/
│   │   └── tasks.json
│   │
│   ├── .env
│   ├── package.json
│   └── server.js
│
├── pages/
│   ├── dashboard.html
│   ├── inspections.html
│   ├── create-inspection.html
│   ├── sync-center.html
│   └── profile.html
│
├── js/
│   ├── common.js
│   ├── dashboard.js
│   ├── inspections.js
│   ├── create-inspection.js
│   ├── sync-center.js
│   └── profile.js
│
├── index.html
├── login.html
├── register.html
├── style.css
├── app.js
├── auth.js
├── dashboard-auth.js
├── manifest.json
├── sw.js
└── README.md
```

---

## Application Workflow

1. The user registers or logs in.
2. The backend validates credentials and generates a JWT.
3. The frontend uses the JWT to access protected APIs.
4. Inspection records are stored locally in IndexedDB.
5. Offline changes are added to the synchronization queue.
6. When internet connectivity returns, pending operations are sent to the backend.
7. Successfully synchronized operations are removed from the queue.

---

## Installation and Setup

### Prerequisites

Install the following tools:

- Node.js
- npm
- Visual Studio Code
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/fieldsync.git
```

Navigate into the project:

```bash
cd fieldsync
```

### 2. Install Backend Dependencies

```bash
cd backend
npm install
```

### 3. Configure Environment Variables

Create a `.env` file inside the backend directory.

```env
PORT=5000
JWT_SECRET=your_secure_secret_key
```

Use a strong secret for JWT signing. Do not commit your actual `.env` file to GitHub.

### 4. Start the Backend Server

```bash
npm run dev
```

Backend server:

```text
http://localhost:5000
```

Health check:

```text
http://localhost:5000/api/health
```

### 5. Start the Frontend

Open the project root folder in Visual Studio Code.

Use the Live Server extension to launch:

```text
index.html
```

The application will open in your browser.

---

## API Endpoints

Base URL:

```text
http://localhost:5000/api
```

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | /auth/register | Register a new user |
| POST | /auth/login | Authenticate user |
| GET | /auth/me | Get authenticated user |

### Inspection Management

All inspection endpoints require a valid JWT.

| Method | Endpoint | Description |
|---|---|---|
| GET | /tasks | Retrieve user inspections |
| GET | /tasks/:id | Retrieve an inspection |
| POST | /tasks | Create an inspection |
| PUT | /tasks/:id | Update an inspection |
| DELETE | /tasks/:id | Delete an inspection |

---

## Offline Synchronization

FieldSync uses an offline-first approach.

When the application is offline:

- Users can work with locally stored inspection data.
- Changes are recorded in IndexedDB.
- Pending operations are maintained in a synchronization queue.

When connectivity is restored:

- The application attempts to process pending operations.
- Data is sent to the authenticated backend API.
- Successfully processed operations are removed from the queue.

This approach helps reduce data loss during temporary network interruptions.

---

## Future Improvements

- Migration from JSON file storage to PostgreSQL or MongoDB.
- Role-based access control.
- Image attachments for inspection records.
- GPS-based inspection tracking.
- Advanced analytics and reporting.
- Improved synchronization conflict resolution.
- Cloud deployment and production monitoring.

---

## What I Learned

Through this project, I gained practical experience with:

- Building a full-stack application using JavaScript.
- Developing RESTful APIs using Express.js.
- Implementing JWT authentication.
- Working with IndexedDB.
- Implementing offline-first application architecture.
- Managing asynchronous API requests.
- Handling network connectivity events.
- Designing reusable JavaScript modules.
- Integrating frontend and backend systems.

---

## Author

**Soma Priya Gundreddy**

- GitHub: https://github.com/priya250104
- LinkedIn: https://linkedin.com/in/soma-priya-gundreddy

---

## License

This project is developed for educational and portfolio purposes.
