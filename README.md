
# FieldSync – Offline-First Field Operations Management Platform

FieldSync is a web-based field operations and inspection management application designed to help field teams manage inspections, track tasks, and synchronize data even when internet connectivity is unavailable.

## Features

- User registration and login
- JWT-based authentication
- Secure password hashing
- Dashboard for managing field operations
- Create, view, edit, and delete inspections
- User-specific task management
- Offline data storage using IndexedDB
- Background synchronization when connectivity returns
- Sync Center for monitoring synchronization
- Profile management
- Responsive web interface
- Service Worker support

## Tech Stack

### Frontend
- HTML5
- CSS3
- JavaScript
- IndexedDB
- Service Workers

### Backend
- Node.js
- Express.js
- REST API
- JSON file storage

### Authentication
- JSON Web Tokens (JWT)
- bcryptjs

### Development Tools
- Visual Studio Code
- Git
- GitHub
- Live Server

## Project Architecture

```text
FieldSync/
│
├── index.html
├── login.html
├── register.html
├── style.css
├── auth.js
├── dashboard-auth.js
├── manifest.json
├── sw.js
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
└── backend/
    ├── server.js
    ├── middleware/
    │   └── authMiddleware.js
    ├── routes/
    │   └── authRoutes.js
    ├── data/
    ├── package.json
    └── .env
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/priya250104/fieldsync.git
```

### 2. Open the project

```bash
cd fieldsync
```

### 3. Install backend dependencies

```bash
cd backend
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the backend folder.

```env
PORT=5000
JWT_SECRET=your_secure_random_secret
JWT_EXPIRES_IN=1d
```

Use your own secure secret. Never commit `.env` to GitHub.

### 5. Start the backend

```bash
npm run dev
```

### 6. Start the frontend

Open the project using VS Code Live Server.

Open `index.html` in your browser through Live Server.

For local development, configure the frontend API URL to:

```javascript
http://localhost:5000/api
```

## Offline Functionality

FieldSync uses IndexedDB to store inspection data locally.

When the internet connection is unavailable:
- Users can continue working with locally stored data.
- Changes are added to a synchronization queue.
- Pending operations are retained until synchronization succeeds.

When connectivity returns, the application attempts to synchronize pending changes with the backend.

## Security

- Password hashing using bcryptjs
- JWT-based authentication
- Protected backend routes
- User-specific data access
- Environment variables for secret configuration

## Future Enhancements

- PostgreSQL database integration
- Role-based access control
- Advanced analytics and reporting
- Image uploads for inspections
- Real-time synchronization monitoring
- Improved conflict resolution
- Automated testing


## Application Screenshots

### Dashboard
![FieldSync Dashboard](screenshots/dashboard.png)

### Inspections
![Inspection Management](screenshots/inspections.png)

### Create Inspection
![Create Inspection](screenshots/create-inspection.png)

### Sync Center
![Synchronization Center](screenshots/sync-center.png)

### User Profile
![User Profile](screenshots/profile.png)


## Author

**Soma Priya Gundreddy**

B.Tech – Computer Science and Engineering (Artificial Intelligence)

GitHub: https://github.com/priya250104

LinkedIn: https://linkedin.com/in/soma-priya-gundreddy

---

⭐ If you find this project interesting, consider giving it a star!
